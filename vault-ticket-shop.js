/* Preserve purchases made before the Vault shop closed, including saved debits awaiting delivery. */
(() => {
  'use strict';
  const offers={...window.TicketLimitedUnits,...window.AdminityShop.offers};
  const idValid=id=>typeof id==='string'&&/^[a-z0-9-]{12,64}$/i.test(id);

  function grant(profile,key,price,owned){
    if(!Number.isSafeInteger(price)||price<=0||profile.vaultShop.receipts?.[key]>0)return false;
    profile.vaultShop={...profile.vaultShop,receipts:{...profile.vaultShop.receipts,[key]:price}};
    if(owned&&!AdminityShop.owned(profile,key))AdminityShop.setOwned(profile,key,1);
    return true;
  }

  function mergePurchases(profile,stored){
    const prior=stored?.vaultShop;
    if(!idValid(prior?.id)||(profile.vaultShop?.id&&profile.vaultShop.id!==prior.id))return;
    profile.vaultShop??={id:prior.id,receipts:{}};
    for(const key of Object.keys(offers))grant(profile,key,prior.receipts?.[key],AdminityShop.owned(stored,key));
  }

  document.addEventListener('DOMContentLoaded',()=>{
    const id=M.vaultShop?.id;
    if(!idValid(id))return;
    let orders;
    try{orders=JSON.parse(localStorage.getItem('vault_party_v10')||'null')?.tdPurchases?.[id]}catch{return}
    if(!orders)return;
    let changed=false;
    for(const key of Object.keys(offers))changed=grant(M,key,orders[key],true)||changed;
    if(changed)save();
  });
  addEventListener('storage',event=>{
    if(event.key!=='vtd'||!event.newValue)return;
    try{
      const stored=JSON.parse(event.newValue);
      if(stored?.accountRevision===M.accountRevision)mergePurchases(M,stored);
    }catch{}
  });
  window.VaultTicketShop={mergePurchases};
})();
