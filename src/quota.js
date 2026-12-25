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
  }
  async fetch(request) {
    const {ticket,id,action}=await request.json();
    const run=(...args)=>this.sql.exec(...args);
    if(action==='done'){
      run('DELETE FROM inflight WHERE ticket=?',ticket);
      return new Response(null,{status:204});
    }
    const now=Date.now(), reserve=rules(action,id,now);
    const retry=this.storage.transactionSync(()=>{
      run('DELETE FROM meter WHERE until_ms>0 AND until_ms<=?',now);
      run('DELETE FROM inflight WHERE until_ms<=?',now);
      if(action!=='mcp'){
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

