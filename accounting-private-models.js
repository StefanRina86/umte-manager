/* Modelli contabili originali custoditi in Supabase con accesso per ruolo.
 * Nessun modello aziendale e nessun dato personale è incorporato nel sito pubblico. */
(function(){
'use strict';
const shared=window.UMTE_SHARED||{},role=shared.user?.role;
const allowed=['owner','specialist','administrative','chief'].includes(role);
window.UMTE_TEMPLATES=window.UMTE_TEMPLATES||{};
window.UMTE_MODEL_READY=(async()=>{
 if(!allowed)return;
 const config=window.UMTE_CLOUD_CONFIG;
 if(!window.UMTECloudClient&&(!window.supabase?.createClient||!config?.url||!config?.key))throw new Error('Connessione ai modelli contabili non disponibile.');
 const client=window.UMTECloudClient||window.supabase.createClient(config.url,config.key,{auth:{storageKey:'umte-manager-auth',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 const {data:sessionData,error:sessionError}=await client.auth.getSession();
 if(sessionError||!sessionData.session)throw new Error('Sessione non disponibile per i modelli contabili.');
 const {data,error}=await client.from('umte_manager_accounting_templates')
   .select('template_type,file_b64').in('template_type',['rp','overtime','superior']);
 if(error)throw new Error('Impossibile leggere i modelli aziendali: '+error.message);
 const records=new Map((data||[]).map(item=>[item.template_type,item.file_b64]));
 for(const type of ['rp','overtime','superior']){
  const value=records.get(type);
  if(!value||!value.startsWith('UEsDB'))throw new Error('Modello aziendale '+type+' non presente o non autorizzato.');
  window.UMTE_TEMPLATES[type]=value;
 }
 window.UMTE_MS_ORIGINAL_TEMPLATE=window.UMTE_TEMPLATES.superior;
})();
window.UMTE_MODEL_READY.catch(error=>{console.error('Modelli contabili:',error.message);});
})();