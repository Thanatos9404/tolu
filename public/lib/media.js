// Media stays in the page until the shopper explicitly chooses to send it.
// In particular, never send an original file, filename, GPS or EXIF data.
export function toBase64(bytes) {
  let chars='';
  for(let pos=0;pos<bytes.length;pos+=16384)chars+=String.fromCharCode(...bytes.subarray(pos,pos+16384));
  return btoa(chars);
}

export function pcmWav(samples,sampleRate) {
  const count=Math.min(320000,Math.floor(samples.length*16000/sampleRate));
  if(count<3200)throw new Error('audio');
  const bytes=new Uint8Array(44+2*count);
  const view=new DataView(bytes.buffer);
  const label=(i,t)=>bytes.set(new TextEncoder().encode(t),i);
  const u=(i,n)=>view.setUint32(i,n,true),s=(i,n)=>view.setUint16(i,n,true);
  label(0,'RIFF');u(4,bytes.length-8);label(8,'WAVEfmt ');u(16,16);
  s(20,1);s(22,1);u(24,16000);u(28,32000);s(32,2);s(34,16);label(36,'data');u(40,2*count);
  for(let i=0;i<count;i++){
    const src=i*sampleRate/16000;
    const a=Math.floor(src),frac=src-a;
    const v=(1-frac)*samples[a]+frac*(samples[a+1]??samples[a]);
    view.setInt16(44+i*2,Math.round(Math.min(1,Math.max(-1,v))*32767),true);
  }
  return bytes;
}

export async function toWav(blob) {
  const ctx=new AudioContext();
  try {
    const buffer=await ctx.decodeAudioData(await blob.arrayBuffer());
    if(buffer.duration>21)throw new Error('length');
    return pcmWav(buffer.getChannelData(0),buffer.sampleRate);
  }finally{await ctx.close();}
}

export async function photo(file) {
  if(file.size>15000000||!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type))throw new Error('photo');
  const img=await createImageBitmap(file);
  try {
    const scale=Math.min(1,1600/Math.max(img.width,img.height));
    const c=document.createElement('canvas');
    c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);
    if(c.width<50||c.height<50)throw new Error('photo');
    const p=c.getContext('2d');
    p.fillStyle='white';p.fillRect(0,0,c.width,c.height);p.drawImage(img,0,0,c.width,c.height);
    return c;
  }finally{img.close();}
}

export function cropImage(c,top,bottom) {
  const a=Math.round(c.height*top/100),b=Math.round(c.height*(100-bottom)/100);
  const cropped=document.createElement('canvas');
  cropped.width=c.width;cropped.height=b-a;
  if(b-a<50)throw new Error('photo');
  cropped.getContext('2d').drawImage(c,0,-a);
  for(const quality of [0.9,0.78,0.6]){
    const data=cropped.toDataURL('image/jpeg',quality).split(',')[1];
    if(data.length<=1400000)return data;
  }
  throw new Error('photo');
}
