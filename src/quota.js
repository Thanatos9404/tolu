// One globally named SQLite-backed Durable Object. Reserve atomically BEFORE
// any upstream request. A failed call still consumes its full reservation.
// "units" are conservative usage weights, not provider billing records.
export const weights = Object.freeze({ text:12, voice:48, shelf:40, bill:180, ask:28, speak:85, mcp:0 });
const MINUTE=60_000, DAY=86_400_000;
export const dayOf = now => Math.floor((now+19_800_000)/DAY); // IST
export function rules(action,id,now) {
  const minute=Math.floor(now/MINUTE), day=dayOf(now), next=(day+1)*DAY-19_800_000;
  const within=(name,cap,inc=1)=>[name+'@'+minute,inc,cap,(minute+1)*MINUTE];
  const daily=(name,cap,inc=1)=>[name+'#'+day,inc,cap,next];
  if(action==='mcp')return [within('mcp:'+id,30),within('mcp',150),daily('mcp',6000)];
  if(!Object.hasOwn(weights,action))throw new Error('Unknown meter');
  const w=weights[action];
  const restrictions=[
    within('user:'+id,8),within('all',16),daily('user:'+id,48),
    daily('units:'+id,1750,w),daily('units',10500,w),['campaign',w,50000,0]
  ];
  if(action==='bill')restrictions.push(within('documents',3),daily('documents:'+id,4),daily('documents',30));
  if(action==='voice')restrictions.push(within('clips',9),daily('clips:'+id,14));
  if(action==='speak')restrictions.push(within('readouts',10),daily('readouts:'+id,14));
  return restrictions;
}

export class Quota {
  constructor(ctx) {
    this.sql=ctx.storage.sql;
    this.storage=ctx.storage;
    this.sql.exec('CREATE TABLE IF NOT EXISTS meter (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until_ms INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS inflight (ticket TEXT PRIMARY KEY, client TEXT, until_ms INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS pause (scope TEXT PRIMARY KEY, until_ms INTEGER NOT NULL)');
  }
  cleanup(now) {
    this.sql.exec('DELETE FROM meter WHERE until_ms>0 AND until_ms<=?',now);
    this.sql.exec('DELETE FROM inflight WHERE until_ms<=?',now);
    this.sql.exec('DELETE FROM pause WHERE until_ms<=?',now);
  }
  async alarm() {
    // Expire the previous day's per-client keys even after the last visitor.
    const now=Date.now();
    this.cleanup(now);
    const next=this.sql.exec('SELECT MAX(until_ms) AS at FROM (SELECT until_ms FROM meter UNION ALL SELECT until_ms FROM inflight UNION ALL SELECT until_ms FROM pause)').one().at;
    if(next>now)await this.storage.setAlarm(next+1000);
  }
  async fetch(request) {
    const {ticket,id,action,cooldown}=await request.json();
    const run=(...args)=>this.sql.exec(...args);
    if(action==='done'){
      this.storage.transactionSync(()=>{
        if(Number.isSafeInteger(cooldown)&&cooldown>0&&cooldown<=86_400){
          run("INSERT INTO pause VALUES ('upstream',?) ON CONFLICT(scope) DO UPDATE SET until_ms=MAX(until_ms,excluded.until_ms)",Date.now()+cooldown*1000);
        }
        run('DELETE FROM inflight WHERE ticket=?',ticket);
      });
      return new Response(null,{status:204});
    }
    const now=Date.now(), reserve=rules(action,id,now);
    const nextDay=(dayOf(now)+1)*DAY-19_800_000;
    if(this.expiry!==nextDay) {
      const current=await this.storage.getAlarm();
      if(current==null||current>nextDay+1000)await this.storage.setAlarm(nextDay+1000);
      this.expiry=nextDay;
    }
    const retry=this.storage.transactionSync(()=>{
      this.cleanup(now);
      if(action!=='mcp'){
        const paused=run("SELECT until_ms FROM pause WHERE scope='upstream'").toArray()[0];
        if(paused)return Math.ceil((paused.until_ms-now)/1000);
        const row=run('SELECT COUNT(*) AS active,COUNT(CASE WHEN client=? THEN 1 END) AS mine FROM inflight',id).one();
        if(row.active>=5||row.mine>=2)return 8;
      }
      for (const [k,inc,cap,until] of reserve){
        const prior=run('SELECT n FROM meter WHERE k=?',k).toArray()[0]?.n||0;
        if(prior+inc>cap)return until?Math.ceil((until-now)/1000):86400;
      }
      for (const [k,inc,,until] of reserve){
        run('INSERT INTO meter VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET n=n+excluded.n',k,inc,until);
      }
      if(action!=='mcp')run('INSERT INTO inflight VALUES(?,?,?)',ticket,id,now+90000);
      return 0;
    });
    return Response.json({retry});
  }
}

