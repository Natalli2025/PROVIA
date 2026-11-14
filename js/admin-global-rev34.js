'use strict';
(() => {
 const $ = id => document.getElementById(id);
 const status = message => { $('connection').textContent=message; };
 const alert = message => { $('alert').hidden=!message; $('alert').textContent=message||''; };
 const cell = (row,value) => {const td=document.createElement('td');td.textContent=value==null?'—':String(value);row.append(td);};
 const render = rows => {
   const body=$('institution-rows');body.replaceChildren();$('stats').replaceChildren();
   const stat=document.createElement('div');stat.className='stat';
   const number=document.createElement('strong');number.textContent=String(rows.length);
   const label=document.createElement('span');label.textContent='Instituições cadastradas';stat.append(number,label);$('stats').append(stat);
   if(!rows.length){const tr=document.createElement('tr');const td=document.createElement('td');td.colSpan=3;td.textContent='Nenhuma instituição cadastrada.';tr.append(td);body.append(tr);return;}
   for(const item of rows){const tr=document.createElement('tr');cell(tr,item.nome||item.nome_fantasia);cell(tr,item.sigla);cell(tr,item.status);body.append(tr);}
 };
 async function load() {
   alert('');status('Verificando autorização…');
   const auth=window.PROVIA_NEON_AUTH;
   if(!auth || typeof auth.token!=='function'){status('Autenticação indisponível');alert('O módulo Neon Auth não foi carregado.');return;}
   try {
     const token=await auth.token();
     if(!token){status('Sessão não autenticada');alert('Entre na plataforma com uma conta de Administrador Global antes de acessar esta página.');return;}
     const response=await fetch('/api/admin-instituicoes',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
     const data=await response.json();
     if(!response.ok||!data.ok||data.admin_global!==true){status(response.status===403?'Acesso negado':'Serviço indisponível');alert(response.status===403?'Acesso exclusivo da Administração Global.':'Não foi possível consultar as instituições.');return;}
     if(!Array.isArray(data.instituicoes))throw new Error('Invalid response');
     render(data.instituicoes);status('Conectado · Administração Global');
   }catch{status('Falha de conexão');alert('Não foi possível carregar os dados. Tente novamente.');}
 }
 document.querySelectorAll('nav button[data-view]').forEach(button=>button.addEventListener('click',()=>{
   document.querySelectorAll('nav button[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
   document.querySelectorAll('section.panel').forEach(s=>s.hidden=s.id!==button.dataset.view);
 }));
 $('refresh').addEventListener('click',load);load();
})();