'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const transitions = Object.freeze({RECEBIDA:['EM_TRIAGEM'],EM_TRIAGEM:['EM_ANALISE','REJEITADA'],EM_ANALISE:['APROVADA','REJEITADA']});
  const messages = {401:'Sessão expirada. Volte à página inicial e entre novamente.',403:'Operação não autorizada para este vínculo.',409:'Conflito ou transição inválida. Atualize a lista.',503:'Serviço indisponível ou ainda não habilitado na homologação.'};
  let profiles=[], offset=0, busy=false;
  const status = text => { $('status').textContent=text; };
  const institution = () => $('instituicao').value;
  const canWrite = () => profiles.some(p=>p.instituicao_id===institution() && ['ADMIN_INSTITUICAO','COORDENADOR'].includes(p.perfil));
  function invalidateSession() {
    profiles=[];
    offset=0;
    $('lista').replaceChildren();
    $('lista').dataset.more='false';
    $('instituicao').replaceChildren();
    $('criar').reset();
    $('criar').hidden=true;
    $('area').hidden=true;
  }
  async function request(path, body) {
    let token;
    try {
      token=await window.PROVIA_NEON_AUTH?.token?.();
    } catch {
      invalidateSession();
      throw new Error(messages[401]);
    }
    if(typeof token!=='string'||!token.trim()) {
      invalidateSession();
      throw new Error(messages[401]);
    }
    const response=await fetch(path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',redirect:'error'});
    if(response.status===401||response.status===403) {
      invalidateSession();
    }
    if (!response.ok) throw new Error(messages[response.status]||'Não foi possível concluir a operação.');
    const result=await response.json();
    if(result?.ok!==true) throw new Error('Resposta inválida do servidor.');
    return result;
  }
  function element(tag,text) { const el=document.createElement(tag); if(text!==undefined) el.textContent=String(text); return el; }
  async function run(operation) {
    if(busy)return; busy=true;
    const controls=Array.from($('area').querySelectorAll('button,input,textarea,select'));
    const previous=controls.map(el=>el.disabled);
    controls.forEach(el=>el.disabled=true);
    try { await operation(); } catch(error) { status(error instanceof Error?error.message:'Operação indisponível.'); }
    finally { controls.forEach((el,i)=>el.disabled=previous[i]); busy=false; $('prev').disabled=offset===0; $('next').disabled=$('lista').dataset.more!=='true'; }
  }
  async function load() {
    $('lista').replaceChildren(); $('lista').dataset.more='false';
    $('criar').hidden=!canWrite(); status('Consultando demandas...');
    const result=await request('/api/v1/demandas?'+new URLSearchParams({instituicao_id:institution(),limit:'25',offset:String(offset)}));
    if(!Array.isArray(result.demandas)||result.demandas.length>25)throw new Error('Lista inválida.');
    if(!result.demandas.every(item=>
      item&&typeof item.id==='string'&&uuid.test(item.id)&&
      typeof item.titulo==='string'&&
      typeof item.status==='string'
    )) throw new Error('Lista de registros invalida.');
    for(const item of result.demandas) {
      if(!item||!uuid.test(item.id)||typeof item.titulo!=='string'||typeof item.status!=='string')throw new Error('Registro inválido.');
      const card=element('article');card.className='panel';
      card.append(element('h3',item.titulo),element('p',`${item.codigo??''} · ${item.status}`));
      const detail=element('button','Ver detalhes');detail.type='button';detail.className='btn ghost';
      const description=element('p');detail.onclick=()=>run(async()=>{const result=await request('/api/v1/demandas?'+new URLSearchParams({instituicao_id:institution(),demanda_id:item.id}));if(result.demanda?.id!==item.id)throw new Error('Registro divergente.');description.textContent=result.demanda.descricao??'';status('Detalhes consultados.');});card.append(detail,description);
      if(canWrite()&&Object.hasOwn(transitions,item.status)) {
        const form=element('form'), select=element('select'), reason=element('textarea'), button=element('button','Confirmar transição');
        select.setAttribute('aria-label','Novo status');reason.setAttribute('aria-label','Justificativa');reason.placeholder='Justificativa (mínimo 10 caracteres para rejeição)';reason.maxLength=2000;
        for(const value of transitions[item.status]) {const option=element('option',value);option.value=value;select.append(option);}
        button.className='btn';form.append(select,reason,button);form.onsubmit=event=>{event.preventDefault();if(busy)return;const next=select.value,why=reason.value.trim();if(next==='REJEITADA'&&Array.from(why).length<10){status('Informe uma justificativa com pelo menos 10 caracteres.');return;}run(async()=>{const result=await request('/api/v1/demandas/transicionar',{demanda_id:item.id,status_esperado:item.status,status_novo:next,justificativa:why||null});if(result.demanda_id!==item.id)throw new Error('Confirmação divergente. Atualize antes de repetir.');status('Transição confirmada.');await load();});};card.append(form);
      }
      $('lista').append(card);
    }
    $('lista').dataset.more=String(result.demandas.length===25);status(result.demandas.length?`${result.demandas.length} demanda(s) nesta página.`:'Nenhuma demanda disponível nesta página.');
  }
  $('criar').onsubmit=event=>{event.preventDefault();if(busy||!canWrite())return;const form=event.currentTarget,fields=new FormData(form),id=institution();run(async()=>{const result=await request('/api/v1/demandas/criar',{titulo:String(fields.get('titulo')).trim(),descricao:String(fields.get('descricao')).trim(),categoria:String(fields.get('categoria')).trim()||null,origem:'INSTITUICAO',instituicao_responsavel_id:id,instituicao_origem_id:id});if(!uuid.test(result.demanda_id))throw new Error('Confirmação inválida. Consulte a lista antes de repetir.');form.reset();offset=0;await load();});};
  $('instituicao').onchange=()=>run(async()=>{offset=0;$('criar').reset();await load();});$('refresh').onclick=()=>run(load);$('prev').onclick=()=>run(async()=>{offset=Math.max(0,offset-25);await load();});$('next').onclick=()=>run(async()=>{offset+=25;await load();});
  run(async()=>{const me=await request('/api/me');if(me.autenticado!==true||!Array.isArray(me.perfis_academicos))throw new Error('Sessão não reconhecida.');profiles=me.perfis_academicos.filter(p=>p&&typeof p.instituicao_id==='string'&&uuid.test(p.instituicao_id));const ids=[...new Set(profiles.map(p=>p.instituicao_id))];if(!ids.length)throw new Error('Nenhum vínculo institucional disponível.');for(const id of ids){const option=element('option',id);option.value=id;$('instituicao').append(option);}$('area').hidden=false;await load();});
})();
