document.getElementById('forget').onclick=()=>{
  try {
    for(const k of ['tolu.packs.v1','tolu.bill.v1','tolu.cart.v1','tolu.list.v1','tolu.pick.v1','tolu.match.v1'])sessionStorage.removeItem(k);
    localStorage.removeItem('tolu.language');
    sessionStorage.setItem('tolu.reset',String(Date.now()));
    location.replace('/');
  } catch {document.getElementById('result').textContent='Storage is blocked in this browser. Close Tolu tabs and clear site data in browser settings.';}
};
