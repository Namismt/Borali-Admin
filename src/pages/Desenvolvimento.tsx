import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import './Desenvolvimento.css'
import { collection, doc, onSnapshot, getDocsFromServer, getDocFromServer, runTransaction, serverTimestamp } from 'firebase/firestore'
import type { Transaction } from 'firebase/firestore'
import { db } from '../firebase'

type Projeto = 'Borali' | 'Borali Admin'
type Tipo = 'Tarefa' | 'Marco' | 'Ideia' | 'Bug' | 'Versão'
type Status = 'Pendente' | 'Em andamento' | 'Em validação' | 'Concluído'
type Registro = { id: string; projeto: Projeto; tipo: Tipo; titulo: string; status: Status; prioridade: string; descricao: string; data: string; etapa?: string; dataInicio?: string; prazo?: string; concluidoEm?: string; progresso?: number; dependencias?: string[] }
type Subtarefa = {id:string; titulo:string; concluida:boolean}
function progressoSubs(s:Subtarefa[]){return s.length?Math.floor(s.filter(x=>x.concluida).length*100/s.length):0}
const tipos: Tipo[] = ['Tarefa','Marco','Ideia','Bug','Versão']
const estados: Status[] = ['Pendente','Em andamento','Em validação','Concluído']
const prioridades = ['Baixa','Média','Alta','Crítica']
const inicial: Registro[] = []
function seed(projeto: Projeto, tipo: Tipo, status: Status, titulos: string[]) {
  titulos.forEach(titulo => inicial.push({id: `inicial-${inicial.length}`, projeto,tipo,status,titulo,prioridade:'Média',descricao:'',data:''}))
}
seed('Borali','Tarefa','Concluído',['Mapa e geolocalização','Busca de estabelecimentos','Listas e avaliações','Coleções personalizadas','Roteiros e orçamento','Memórias gastronômicas','Roleta gastronômica','Sistema de atualização OTA','Identidade visual Borali','Repositório GitHub'])
seed('Borali','Tarefa','Em validação',['Autenticação Google','Descoberta personalizada','Validação OTA 07'])
seed('Borali','Ideia','Pendente',['Passaporte gastronômico','Desafios gastronômicos','Monte meu dia','Exportação de roteiros','Retrospectivas','Cupons e parcerias'])
seed('Borali','Versão','Concluído',['APK 2.2.0 — code 8'])
Object.assign(inicial[inicial.length-1],{data:'2026-12-16',descricao:'Build e02e543b-dbe9-48bb-9d91-d8e755e0ef96; runtime d4f9cc12ab96835d1b831730afdd0c9dd17a2b9a; instalação confirmada. Testes funcionais e OTA pendentes.'})
seed('Borali Admin','Marco','Concluído',['A01 — Interface administrativa','A02 — Autenticação e segurança','A03.4 — Repositório independente'])
seed('Borali Admin','Tarefa','Em andamento',['A03 — Histórico do desenvolvimento'])
seed('Borali Admin','Tarefa','Pendente',['A04 — Roadmap','A05 — GitHub','A06 — Firebase','A07 — Analytics','A08 — Infraestrutura','A09 — Financeiro','A10 — Plus','A11 — Marketing','A12 — Parcerias','A13 — Cupons','A14 — Relatórios','A15 — Automações'])
const chave = 'borali-admin-desenvolvimento-preview-v1'
function dataReal(v: string): boolean {
  if (!v) return true
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(v + 'T00:00:00Z')
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === v
}
function hoje(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
function percentual(r: Registro): number { return r.status==='Concluído'?100:r.progresso??0 }
function valido(r: unknown): r is Registro {
  if (!r || typeof r !== 'object') return false
  const x = r as Registro
  return typeof x.id === 'string' && /^[a-zA-Z0-9-]{1,160}$/.test(x.id)
    && ['Borali','Borali Admin'].includes(x.projeto) && tipos.includes(x.tipo)
    && estados.includes(x.status) && prioridades.includes(x.prioridade)
    && typeof x.titulo === 'string' && x.titulo.trim().length > 0 && x.titulo.length <= 160
    && typeof x.descricao === 'string' && x.descricao.length <= 4000
    && (x.etapa===undefined || (typeof x.etapa==='string' && x.etapa.length<=80))
    && [x.dataInicio,x.prazo,x.concluidoEm].every(v=>v===undefined || (typeof v==='string' && (v==='' || /^\d{4}-\d{2}-\d{2}$/.test(v))))
    && (x.progresso===undefined || (Number.isInteger(x.progresso) && x.progresso>=0 && x.progresso<=100))
    && (x.dependencias===undefined || (Array.isArray(x.dependencias) && x.dependencias.length<=20 && new Set(x.dependencias).size===x.dependencias.length && x.dependencias.every(id=>typeof id==='string' && /^[a-zA-Z0-9-]{1,160}$/.test(id))))
    && typeof x.data === 'string' && (x.data === '' || /^\d{4}-\d{2}-\d{2}$/.test(x.data))
}
function campos(r: Registro): Registro {
  return {id:r.id, projeto:r.projeto, tipo:r.tipo, titulo:r.titulo, status:r.status, prioridade:r.prioridade, descricao:r.descricao, data:r.data, etapa:r.etapa??'', dataInicio:r.dataInicio??'', prazo:r.prazo??'', concluidoEm:r.concluidoEm??'', progresso:percentual(r), dependencias:r.dependencias??[]}
}
function carregar(): Registro[] {
  const raw = localStorage.getItem(chave)
  const dados: unknown = raw === null ? inicial : JSON.parse(raw)
  if (!Array.isArray(dados) || !dados.every(valido) || new Set(dados.map(r=>r.id)).size !== dados.length || dados.length > 499) throw new Error('Dados locais inválidos ou acima do limite de migração. Preserve o armazenamento e solicite revisão.')
  return dados.map(campos)
}
const marcador = doc(db,'configuracaoDesenvolvimento','migracao-v1')
const colecao = collection(db,'desenvolvimento')
const controle = doc(db,'configuracaoDesenvolvimento','dependencias-v1')
function pendentes(r:Registro, todos:Registro[]){return (r.dependencias??[]).filter(id=>todos.find(x=>x.id===id)?.status!=='Concluído')}
function validarGrafo(todos:Registro[], novo:Registro|null, id:string){
 const mapa=new Map(todos.map(r=>[r.id,r])); if(novo)mapa.set(id,novo);else mapa.delete(id)
 const ativos=new Set<string>(), vistos=new Set<string>()
 function visitar(k:string){
  if(ativos.has(k))throw new Error('Dependência circular não permitida.')
  if(vistos.has(k))return
  const r=mapa.get(k);if(!r)throw new Error('Registro referenciado por outra tarefa ou dependência inexistente.')
  ativos.add(k)
  for(const d of r.dependencias??[]){
   if(r.status==='Concluído'&&mapa.get(d)?.status!=='Concluído')throw new Error('Conclusão bloqueada: há dependências pendentes ou tarefas concluídas que dependem deste registro.')
   visitar(d)
  }
  ativos.delete(k);vistos.add(k)
 }
 for(const k of mapa.keys())visitar(k)
}
async function transacaoGrafo(tarefa:(tx:Transaction,todos:Registro[])=>Promise<void>){
 const versao=await getDocFromServer(controle)
 const dados=await getDocsFromServer(colecao)
 const todos=dados.docs.map(d=>d.data())
 if(!todos.every(valido))throw new Error('Registros inválidos. Operação bloqueada.')
 await runTransaction(db,async tx=>{
  const atual=await tx.get(controle)
  if(atual.exists()!==versao.exists()||atual.data()?.revisao!==versao.data()?.revisao)throw new Error('Outra alteração ocorreu. Tente novamente.')
  await tarefa(tx,todos)
  tx.set(controle,{revisao:crypto.randomUUID(),atualizadoEm:serverTimestamp()})
 })
}

function novo(projeto: Projeto): Registro {return {id:crypto.randomUUID(),projeto,tipo:'Tarefa',titulo:'',status:'Pendente',prioridade:'Média',descricao:'',data:''}}
export default function Desenvolvimento(){
 const [registros,setRegistros]=useState<Registro[]>([])
 const [erro,setErro]=useState('')
 const [arrastado,setArrastado]=useState<string|null>(null)
 const [visao,setVisao]=useState('Resumo')
 const visoes=['Resumo','Registros','Kanban','Calendário','Roadmap','Histórico']
 const [projeto,setProjeto]=useState<Projeto>('Borali')
 const [tipo,setTipo]=useState('Todos')
 const [status,setStatus]=useState('Todos')
 const [busca,setBusca]=useState('')
 const [buscaDep,setBuscaDep]=useState('')
 const [projetoDep,setProjetoDep]=useState('Todos')
 const [edicao,setEdicao]=useState<Registro|null>(null)
 const [subs,setSubs]=useState<Subtarefa[]>([])
 const [originais,setOriginais]=useState<Subtarefa[]>([])
 const [versaoSubs,setVersaoSubs]=useState<string|null>(null)
 const [subsProntas,setSubsProntas]=useState(false)
 const [novaSub,setNovaSub]=useState('')
 const [editandoSub,setEditandoSub]=useState<string|null>(null)
 const [expandido,setExpandido]=useState<string|null>(null)
 const idEdicao=edicao?.id
 useEffect(()=>{
   let ativo=true
   if(!idEdicao)return
   async function carregarSubs(){
     setSubsProntas(false);setSubs([]);setOriginais([]);setNovaSub('');setEditandoSub(null);setVersaoSubs(null)
     try{
       const ref=doc(colecao,idEdicao!)
       const pai=await getDocFromServer(ref)
       const dados=await getDocsFromServer(collection(ref,'subtarefas'))
       const lista=dados.docs.map(d=>({id:d.id,titulo:d.data().titulo as string,concluida:d.data().concluida as boolean}))
       if(lista.length>100||lista.some(x=>typeof x.titulo!=='string'||typeof x.concluida!=='boolean'))throw new Error('Subtarefas inválidas ou acima do limite.')
       if(ativo){setSubs(lista);setOriginais(lista);setVersaoSubs(pai.exists()?JSON.stringify(pai.data().atualizadoEm):null);setSubsProntas(true)}
     }catch{if(ativo)setErro('Não foi possível carregar as subtarefas. Reabra o registro.')}
   }
   void carregarSubs();return ()=>{ativo=false}
 },[idEdicao])
 const [migrado,setMigrado]=useState(false)
 const [pronto,setPronto]=useState(false)
 const [online,setOnline]=useState(false)
 const [ocupado,setOcupado]=useState(false)
 useEffect(()=>{
   return onSnapshot(marcador,{includeMetadataChanges:true},snap=>{
     setPronto(!snap.metadata.fromCache && !snap.metadata.hasPendingWrites)
     setMigrado(snap.exists())
   },()=>{setPronto(false);setErro('Não foi possível consultar a migração. Verifique a conexão e as permissões.')})
 },[])
 useEffect(()=>{
   if(!migrado) return
   return onSnapshot(colecao,{includeMetadataChanges:true},snap=>{
     const dados=snap.docs.map(d=>d.data())
     if(!dados.every(valido)){setOnline(false);setErro('Há registros inválidos no banco.');return}
     const confirmado=!snap.metadata.fromCache && !snap.metadata.hasPendingWrites
      setRegistros(confirmado?dados.map(campos):[]);setOnline(confirmado)
   },()=>{setOnline(false);setRegistros([]);setErro('Acesso aos registros indisponível.')})
 },[migrado])
 const podeEditar=pronto && migrado && online && !ocupado
 async function migrar(){
   if(!pronto || migrado || ocupado)return
   setOcupado(true);setErro('')
   try{
     const dados=carregar()
     if(!window.confirm(`Migrar ${dados.length} registros deste navegador (ou histórico inicial, se não houver dados locais)? Use o computador que contém seu histórico correto.`))return
     const existentes=await getDocsFromServer(colecao)
     if(!existentes.empty)throw new Error('Já existem registros na nuvem sem marcador. Migração bloqueada para evitar sobrescrita.')
     await runTransaction(db,async tx=>{
       const m=await tx.get(marcador)
       if(m.exists())throw new Error('Migração já realizada em outro acesso.')
       for(const r of dados)tx.set(doc(colecao,r.id),{...r,criadoEm:serverTimestamp(),atualizadoEm:serverTimestamp()})
       tx.set(marcador,{concluida:true,data:serverTimestamp()})
     })
   }catch(e){setErro(e instanceof Error?e.message:'Falha na migração. Dados locais preservados.')}
   finally{setOcupado(false)}
 }
 const base=registros.filter(r=>r.projeto===projeto)
 const tarefas=base.filter(r=>r.tipo==='Tarefa'||(r.projeto==='Borali Admin' && r.tipo==='Marco' && /^A0[12] —/.test(r.titulo)))
 const concluidas=tarefas.filter(r=>r.status==='Concluído').length
 const progresso=tarefas.length?Math.round(concluidas/tarefas.length*100):0
 const media=tarefas.length?Math.round(tarefas.reduce((total,r)=>total+percentual(r),0)/tarefas.length):0
 const abertas=tarefas.filter(r=>r.status!=='Concluído')
 const diaAtual=hoje()
 const limite=new Date();limite.setDate(limite.getDate()+7)
 const fimSemana=`${limite.getFullYear()}-${String(limite.getMonth()+1).padStart(2,'0')}-${String(limite.getDate()).padStart(2,'0')}`
 const ordenarPrazo=(a:Registro,b:Registro)=>(a.prazo??'').localeCompare(b.prazo??'')
 const atrasadas=abertas.filter(r=>r.prazo && r.prazo<diaAtual).sort(ordenarPrazo)
 const proximas=abertas.filter(r=>r.prazo && r.prazo>=diaAtual && r.prazo<=fimSemana).sort(ordenarPrazo)
 const criticas=abertas.filter(r=>r.prioridade==='Crítica')
 const semPrazo=abertas.filter(r=>!r.prazo)
 const resumoDisponivel=pronto && migrado && online
 const lista=base.filter(r=>(tipo==='Todos'||r.tipo===tipo)&&(status==='Todos'||r.status===status)&&`${r.titulo} ${r.descricao}`.toLocaleLowerCase().includes(busca.toLocaleLowerCase())).sort((a,b)=>b.data.localeCompare(a.data))
 async function alternarRapido(r:Registro, sub:Subtarefa, lista:Subtarefa[], versao:string){
   if(!podeEditar||edicao)return
   setOcupado(true);setErro('')
   try{await transacaoGrafo(async (tx,todos)=>{
     const ref=doc(colecao,r.id);const pai=await tx.get(ref)
     if(!pai.exists()||JSON.stringify(pai.data().atualizadoEm)!==versao)throw new Error('Registro alterado. Feche e reabra o checklist.')
     const docs=await Promise.all(lista.map(x=>tx.get(doc(ref,'subtarefas',x.id))))
     if(docs.some((d,i)=>!d.exists()||d.data().titulo!==lista[i].titulo||d.data().concluida!==lista[i].concluida))throw new Error('Checklist alterado. Reabra a lista.')
     const proximas=lista.map(x=>x.id===sub.id?{...x,concluida:!x.concluida}:x)
     const atual=pai.data();const reabrir=atual.status==='Concluído'&&proximas.some(x=>!x.concluida)
     if(reabrir){const registro=todos.find(x=>x.id===r.id);if(!registro)throw new Error('Registro inexistente.');validarGrafo(todos,{...registro,status:'Em andamento'},r.id)}
      tx.update(doc(ref,'subtarefas',sub.id),{concluida:!sub.concluida,atualizadoEm:serverTimestamp()})
     tx.update(ref,{progresso:progressoSubs(proximas),...(reabrir?{status:'Em andamento',concluidoEm:''}:{}),atualizadoEm:serverTimestamp()})
   })}catch(e){setErro(e instanceof Error?e.message:'Falha ao atualizar checklist.')}
   finally{setOcupado(false)}
 }
 async function salvar(e: FormEvent<HTMLFormElement>){
   e.preventDefault();if(!podeEditar||!edicao||!edicao.titulo.trim()||!subsProntas)return
   if(subs.some(x=>!x.titulo.trim()) || (edicao.status==='Concluído'&&subs.some(x=>!x.concluida))){setErro('Preencha os títulos e conclua todas as subtarefas antes de finalizar.');return}
   const r=campos({...edicao,titulo:edicao.titulo.trim(), etapa:edicao.etapa?.trim(), concluidoEm:edicao.status==='Concluído'?(edicao.concluidoEm||hoje()):'', progresso:edicao.status==='Concluído'?100:subs.length?progressoSubs(subs):Math.min(edicao.progresso??0,99)})
   if(!valido(r) || ![r.data,r.dataInicio??'',r.prazo??'',r.concluidoEm??''].every(dataReal)){setErro('Confira os campos e as datas.');return}
   if(r.dataInicio && r.prazo && r.prazo<r.dataInicio){setErro('O prazo não pode ser anterior ao início.');return}
   if(r.concluidoEm && ((r.dataInicio && r.concluidoEm<r.dataInicio)||r.concluidoEm>hoje())){setErro('A conclusão deve estar entre o início e hoje.');return}
   const existente=registros.some(x=>x.id===r.id)
   setOcupado(true);setErro('')
   try{await transacaoGrafo(async (tx,todos)=>{
     const ref=doc(colecao,r.id);const snap=await tx.get(ref)
     if(snap.exists()!==existente)throw new Error('Registro alterado em outro acesso. Reabra o formulário.')
     if((snap.exists()?JSON.stringify(snap.data().atualizadoEm):null)!==versaoSubs)throw new Error('Registro alterado. Reabra o formulário.')
     const anteriores=await Promise.all(originais.map(x=>tx.get(doc(ref,'subtarefas',x.id))))
     if(anteriores.some((d,i)=>!d.exists()||d.data().titulo!==originais[i].titulo||d.data().concluida!==originais[i].concluida))throw new Error('Subtarefas alteradas. Reabra o formulário.')
     validarGrafo(todos,r,r.id)
      for(const x of originais)if(!subs.some(y=>y.id===x.id))tx.delete(doc(ref,'subtarefas',x.id))
     for(const x of subs){const anterior=originais.find(y=>y.id===x.id);const subRef=doc(ref,'subtarefas',x.id);if(!anterior)tx.set(subRef,{...x,titulo:x.titulo.trim(),criadoEm:serverTimestamp(),atualizadoEm:serverTimestamp()});else if(anterior.titulo!==x.titulo.trim()||anterior.concluida!==x.concluida)tx.update(subRef,{titulo:x.titulo.trim(),concluida:x.concluida,atualizadoEm:serverTimestamp()})}
     if(existente)tx.update(ref,{...r,atualizadoEm:serverTimestamp()})
     else tx.set(ref,{...r,criadoEm:serverTimestamp(),atualizadoEm:serverTimestamp()})
   });setEdicao(null)}catch(e){setErro(e instanceof Error?e.message:'Falha ao salvar.')}
   finally{setOcupado(false)}
 }
 async function mover(r: Registro, destino: Status){
   if(!podeEditar || r.status===destino || !estados.includes(destino))return
   const conclusao=destino==='Concluído'?hoje():''
   if(conclusao && r.dataInicio && conclusao<r.dataInicio){setErro('A conclusão não pode ser anterior ao início.');return}
   setOcupado(true);setErro('');setArrastado(null)
   try{const pai=await getDocFromServer(doc(colecao,r.id));const filhos=await getDocsFromServer(collection(doc(colecao,r.id),'subtarefas'));
   if(destino==='Concluído'&&filhos.docs.some(d=>d.data().concluida!==true))throw new Error('Conclua todas as subtarefas antes de finalizar.')
   await transacaoGrafo(async (tx,todos)=>{
     const ref=doc(colecao,r.id);const snap=await tx.get(ref)
     const atual=snap.data()
     if(JSON.stringify(atual?.atualizadoEm)!==JSON.stringify(pai.data()?.atualizadoEm))throw new Error('Registro alterado. Tente novamente.')
     if(!valido(atual)||JSON.stringify(campos(atual))!==JSON.stringify(campos(r)))throw new Error('Registro alterado em outro acesso. Tente novamente.')
     validarGrafo(todos,{...atual,status:destino},r.id)
      tx.update(ref,{status:destino,progresso:destino==='Concluído'?100:filhos.empty?Math.min(percentual(atual),99):Math.floor(filhos.docs.filter(d=>d.data().concluida===true).length*100/filhos.size),concluidoEm:conclusao,atualizadoEm:serverTimestamp()})
   })}catch(e){setErro(e instanceof Error?e.message:'Não foi possível mover a tarefa.')}
   finally{setOcupado(false)}
 }
 async function excluir(r: Registro){
   if(!podeEditar||!window.confirm(`Excluir ${r.titulo}?`))return
   setOcupado(true);setErro('')
   try{const ref=doc(colecao,r.id);const pai=await getDocFromServer(ref);const filhos=await getDocsFromServer(collection(ref,'subtarefas'));if(!filhos.empty)throw new Error('Remova as subtarefas e salve antes de excluir o registro.');await transacaoGrafo(async (tx,todos)=>{const snap=await tx.get(ref);validarGrafo(todos,null,r.id);if(JSON.stringify(snap.data()?.atualizadoEm)!==JSON.stringify(pai.data()?.atualizadoEm))throw new Error('Registro alterado. Tente novamente.');if(snap.exists())tx.delete(ref)});if(edicao?.id===r.id)setEdicao(null)}catch(e){setErro(e instanceof Error?e.message:'Não foi possível excluir o registro.')}
   finally{setOcupado(false)}
 }
 return <div className="dev"><div className="page-heading"><p className="eyebrow">GESTÃO DE PROJETOS</p><h1>Desenvolvimento</h1><p>Histórico, tarefas, ideias, bugs e versões.</p></div><div className="notice">{!pronto?'Aguardando conexão com o Firestore…':!migrado?'Migração inicial necessária.':online?'A04.5.4 · Conectado ao Firestore':'Aguardando sincronização · edição bloqueada'}</div>{pronto&&!migrado&&<section className="panel"><p>Importe o histórico apenas uma vez, a partir do navegador correto.</p><button disabled={ocupado} onClick={migrar}>{ocupado?'Migrando…':'Migrar registros'}</button></section>}<div className="dev-toolbar"><div className="dev-tabs">{(['Borali','Borali Admin'] as Projeto[]).map(p=><button key={p} aria-pressed={p===projeto} disabled={ocupado} onClick={()=>{setProjeto(p);setEdicao(null)}}>{p}</button>)}</div><button className="dev-primary" disabled={!podeEditar} onClick={()=>{setVisao('Registros');setEdicao(novo(projeto))}}>+ Novo registro</button></div><nav className="dev-views" aria-label="Visualização do desenvolvimento">{visoes.map(v=><button key={v} aria-pressed={visao===v} disabled={ocupado} onClick={()=>{if(edicao && v!==visao && !window.confirm('Descartar edição não salva?'))return;setEdicao(null);setVisao(v)}}>{v}</button>)}</nav>{erro&&<p role="alert">{erro}</p>}{visao==='Resumo'&&(!resumoDisponivel?<section className="panel">Aguardando dados confirmados pelo Firestore.</section>:<>
 <div className="metrics">{[['Registros',base.length],['Tarefas concluídas',`${concluidas}/${tarefas.length}`],['Taxa de conclusão',`${progresso}%`],['Progresso médio',`${media}%`],['Atrasadas',atrasadas.length],['Próximas entregas',proximas.length],['Críticas abertas',criticas.length],['Abertas sem prazo',semPrazo.length],['Conclusão bloqueada',abertas.filter(r=>pendentes(r,registros).length>0).length]].map(([label,value])=><section className="panel metric" key={label}><p>{label}</p><strong>{value}</strong></section>)}</div>
 <p className="muted dev-summary-note">Indicadores de tarefas e etapas A01/A02 do Admin, com pesos iguais. Entregas de hoje até os próximos 7 dias, inclusive.</p>
 <div className="dev-summary-grid">
 {([{titulo:'Situação das tarefas',categorias:estados,campo:'status'},{titulo:'Prioridade das tarefas',categorias:prioridades,campo:'prioridade'}] as const).map(grupo=><section className="panel dev-summary" key={grupo.campo}><h2>{grupo.titulo}</h2>{grupo.categorias.map(c=>{const n=tarefas.filter(r=>r[grupo.campo]===c).length;return <div key={c}><div className="dev-summary-row"><span>{c}</span><strong>{n}</strong></div><div className="dev-progress dev-mini-progress"><div style={{width:`${tarefas.length?n/tarefas.length*100:0}%`}}/></div></div>})}</section>)}
 {([{titulo:'Tarefas atrasadas',dados:atrasadas},{titulo:'Próximas entregas',dados:proximas},{titulo:'Tarefas críticas abertas',dados:criticas},{titulo:'Tarefas abertas sem prazo',dados:semPrazo}]).map(grupo=><section className="panel dev-summary" key={grupo.titulo}><h2>{grupo.titulo} ({grupo.dados.length})</h2>{grupo.dados.length===0?<p className="muted">Nenhuma tarefa nesta situação.</p>:grupo.dados.map(r=><div className="dev-summary-task" key={r.id}><strong>{r.titulo}</strong><p className="muted">{r.status} · {r.prioridade} · {r.prazo?r.prazo.split('-').reverse().join('/'):'Sem prazo'}</p><button disabled={!podeEditar} onClick={()=>{setTipo('Todos');setStatus('Todos');setBusca('');setEdicao({...r});setVisao('Registros')}}>Editar tarefa</button></div>)}</section>)}
 </div><button disabled={ocupado} onClick={()=>setVisao('Registros')}>Ver registros</button></>)}{visao==='Registros'&&<section className="panel"><h2>Registros do projeto</h2><p className="muted">Progresso das tarefas e etapas A01/A02 do Admin, com pesos iguais.</p><div className="dev-progress"><div style={{width:`${progresso}%`}}/></div><div className="dev-filters"><input aria-label="Buscar registros" placeholder="Buscar registros" value={busca} onChange={e=>setBusca(e.target.value)}/><select aria-label="Tipo" value={tipo} onChange={e=>setTipo(e.target.value)}>{['Todos',...tipos].map(t=><option key={t}>{t}</option>)}</select><select aria-label="Situação" value={status} onChange={e=>setStatus(e.target.value)}>{['Todos',...estados].map(t=><option key={t}>{t}</option>)}</select></div>{edicao&&<form className="dev-form" onSubmit={salvar}><h2>Registro</h2><label>Título<input required maxLength={160} value={edicao.titulo} onChange={e=>setEdicao({...edicao,titulo:e.target.value})}/></label><label>Tipo<select value={edicao.tipo} onChange={e=>setEdicao({...edicao,tipo:e.target.value as Tipo})}>{tipos.map(t=><option key={t}>{t}</option>)}</select></label><label>Situação<select value={edicao.status} onChange={e=>setEdicao({...edicao,status:e.target.value as Status,progresso:e.target.value==='Concluído'?100:Math.min(edicao.progresso??0,99),concluidoEm:e.target.value==='Concluído'?(edicao.concluidoEm||hoje()):''})}>{estados.map(t=><option key={t}>{t}</option>)}</select></label><label>Prioridade<select value={edicao.prioridade} onChange={e=>setEdicao({...edicao,prioridade:e.target.value})}>{prioridades.map(t=><option key={t}>{t}</option>)}</select></label><label>Data (opcional)<input type="date" value={edicao.data} onChange={e=>setEdicao({...edicao,data:e.target.value})}/></label><div className="dev-planning"><label>Etapa<input maxLength={80} value={edicao.etapa??''} onChange={e=>setEdicao({...edicao,etapa:e.target.value})}/></label><label>Data de início<input type="date" value={edicao.dataInicio??''} onChange={e=>setEdicao({...edicao,dataInicio:e.target.value})}/></label><label>Prazo<input type="date" min={edicao.dataInicio||undefined} value={edicao.prazo??''} onChange={e=>setEdicao({...edicao,prazo:e.target.value})}/></label><label>Progresso (%)<input type="number" min={0} max={edicao.status==='Concluído'?100:99} step={1} required disabled={edicao.status==='Concluído'||subs.length>0||!subsProntas} value={subs.length?progressoSubs(subs):percentual(edicao)} onChange={e=>setEdicao({...edicao,progresso:Number(e.target.value)})}/></label>{edicao.status==='Concluído'&&<label>Data de conclusão<input type="date" max={hoje()} value={edicao.concluidoEm||hoje()} onChange={e=>setEdicao({...edicao,concluidoEm:e.target.value})}/></label>}</div><section className="dev-subtasks"><h3>Subtarefas</h3>{!subsProntas?<p className="muted">Aguardando subtarefas…</p>:<><p className="muted">{subs.filter(x=>x.concluida).length} de {subs.length} concluídas · {subs.length?`${progressoSubs(subs)}% automático`:'Progresso manual'}</p><div className="dev-progress dev-mini-progress"><div style={{width:`${progressoSubs(subs)}%`}}/></div><ul className="dev-checklist">{subs.map(sub=><li className="dev-check-row" key={sub.id}><label className="dev-check-label"><input type="checkbox" disabled={!podeEditar} checked={sub.concluida} onChange={e=>{const concluida=e.target.checked;setSubs(old=>old.map(x=>x.id===sub.id?{...x,concluida}:x))}}/><span className={sub.concluida?'dev-checked':''}>{sub.titulo}</span></label>{editandoSub===sub.id&&<input aria-label="Editar título" maxLength={160} required value={sub.titulo} onChange={e=>{const titulo=e.target.value;setSubs(old=>old.map(x=>x.id===sub.id?{...x,titulo}:x))}}/>}<button type="button" disabled={!podeEditar} onClick={()=>setEditandoSub(editandoSub===sub.id?null:sub.id)}>{editandoSub===sub.id?'OK':'Editar'}</button><button type="button" disabled={!podeEditar} onClick={()=>setSubs(old=>old.filter(x=>x.id!==sub.id))}>Excluir</button></li>)}</ul><div className="dev-subtask"><input placeholder="Nova subtarefa" aria-label="Nova subtarefa" maxLength={160} value={novaSub} onChange={e=>setNovaSub(e.target.value)}/><button type="button" disabled={!podeEditar||!novaSub.trim()||subs.length>=100} onClick={()=>{setSubs(old=>[...old,{id:crypto.randomUUID(),titulo:novaSub.trim(),concluida:false}]);setNovaSub('')}}>Adicionar</button></div><p className="muted">As alterações são aplicadas ao salvar o registro.</p></>}</section><section className="dev-subtasks dev-dependencies"><h3>Dependências</h3><p className="muted">{(edicao.dependencias??[]).length-pendentes(edicao,registros).length} de {(edicao.dependencias??[]).length} concluídas</p><div className="dev-progress dev-mini-progress"><div style={{width:`${(edicao.dependencias??[]).length?100*(1-pendentes(edicao,registros).length/(edicao.dependencias??[]).length):0}%`}}/></div>{pendentes(edicao,registros).length>0&&<p className="dev-dep-warning">Conclusão bloqueada · {pendentes(edicao,registros).length} pendente(s)</p>}<ul className="dev-checklist">{(edicao.dependencias??[]).map(id=>{const d=registros.find(x=>x.id===id);return <li className="dev-check-row" key={id}><div className="dev-dep-name"><strong>{d?.titulo??id}</strong><p className="muted">{d?.projeto} · {d?.status??'Indisponível'}</p></div><button type="button" disabled={!podeEditar} onClick={()=>setEdicao({...edicao,dependencias:(edicao.dependencias??[]).filter(x=>x!==id)})}>Remover</button></li>})}</ul><div className="dev-filters"><input aria-label="Buscar dependência" placeholder="Buscar tarefa" value={buscaDep} onChange={e=>setBuscaDep(e.target.value)}/><select aria-label="Projeto da dependência" value={projetoDep} onChange={e=>setProjetoDep(e.target.value)}>{['Todos','Borali','Borali Admin'].map(x=><option key={x}>{x}</option>)}</select></div><div className="dev-dep-results">{registros.filter(d=>d.id!==edicao.id&&!(edicao.dependencias??[]).includes(d.id)&&(projetoDep==='Todos'||d.projeto===projetoDep)&&d.titulo.toLocaleLowerCase().includes(buscaDep.toLocaleLowerCase())).map(d=><div className="dev-check-row" key={d.id}><div className="dev-dep-name"><strong>{d.titulo}</strong><p className="muted">{d.projeto} · {d.status}</p></div><button type="button" disabled={!podeEditar||(edicao.dependencias??[]).length>=20} onClick={()=>{const candidato={...edicao,dependencias:[...(edicao.dependencias??[]),d.id]};try{validarGrafo(registros,candidato,candidato.id);setEdicao(candidato);setErro('')}catch(e){setErro(e instanceof Error?e.message:'Dependência inválida.')}}}>Adicionar</button></div>)}</div><p className="muted">Até 20 dependências por registro. Alterações aplicadas ao salvar.</p></section><label>Descrição<textarea maxLength={4000} value={edicao.descricao} onChange={e=>setEdicao({...edicao,descricao:e.target.value})}/></label><div className="dev-toolbar"><button className="dev-primary" type="submit" disabled={!podeEditar||!subsProntas||(edicao.status==='Concluído'&&pendentes(edicao,registros).length>0)}>Salvar</button><button type="button" disabled={ocupado} onClick={()=>setEdicao(null)}>Cancelar</button></div></form>}{lista.length===0&&<p className="muted">Nenhum registro encontrado.</p>}{lista.map(r=><article className={`dev-record${expandido===r.id&&!edicao?' dev-record-expanded':''}`} key={r.id}><div><strong>{r.titulo}</strong><p className="muted">{r.tipo} · {r.status} · Prioridade {r.prioridade}{r.data?` · ${r.data.split('-').reverse().join('/')}`:''}</p><p className="muted dev-plan-info">{r.etapa?`${r.etapa} · `:''}Progresso: {percentual(r)}%{r.prazo?` · Prazo: ${r.prazo.split('-').reverse().join('/')}`:''}{r.concluidoEm?` · Conclusão: ${r.concluidoEm.split('-').reverse().join('/')}`:''}</p>{(r.dependencias??[]).length>0&&<p className="dev-dep-warning">Dependências: {pendentes(r,registros).length} pendente(s)</p>}{r.descricao&&<p className="dev-description">{r.descricao}</p>}</div><div className="dev-actions"><button type="button" disabled={!podeEditar||!!edicao} aria-expanded={expandido===r.id} onClick={()=>setExpandido(expandido===r.id?null:r.id)}>{expandido===r.id?'Ocultar subtarefas':'Subtarefas'}</button><button disabled={!podeEditar} onClick={()=>setEdicao({...r})}>Editar</button><button disabled={!podeEditar} onClick={()=>excluir(r)}>Excluir</button></div>{expandido===r.id&&!edicao&&<ChecklistRapido registro={r} bloqueado={!podeEditar} alternar={alternarRapido}/>}</article>)}</section>}{visao==='Kanban'&&(!resumoDisponivel?<section className="panel">Aguardando dados confirmados pelo Firestore.</section>:<section className="panel dev-kanban-panel"><h2>Quadro de tarefas</h2><p className="muted">Arraste os cartões ou use o seletor de situação. Apenas tarefas e etapas A01/A02 do Admin.</p><div className="dev-kanban"><div className="dev-kanban-columns">{estados.map((estado,i)=>{const grupo=tarefas.filter(r=>r.status===estado);return <section key={estado} className={`dev-kanban-column dev-kanban-${i}`} onDragOver={e=>{if(podeEditar){e.preventDefault();e.dataTransfer.dropEffect='move'}}} onDrop={e=>{e.preventDefault();const r=tarefas.find(x=>x.id===(e.dataTransfer.getData('text/plain')||arrastado));setArrastado(null);if(r)void mover(r,estado)}}><header><strong>{estado}</strong><span>{grupo.length}</span></header>{grupo.length===0&&<p className="muted">Nenhuma tarefa.</p>}{grupo.map(r=><article className="dev-kanban-card" key={r.id} draggable={podeEditar} onDragStart={e=>{e.dataTransfer.setData('text/plain',r.id);e.dataTransfer.effectAllowed='move';setArrastado(r.id)}} onDragEnd={()=>setArrastado(null)}><strong>{r.titulo}</strong><p className="muted">{r.prioridade}{r.etapa?` · ${r.etapa}`:''}</p><p className="muted">{r.prazo?`Prazo: ${r.prazo.split('-').reverse().join('/')}`:'Sem prazo'}{r.status!=='Concluído'&&r.prazo&&r.prazo<diaAtual?' · Atrasada':''}</p><div className="dev-progress dev-mini-progress"><div style={{width:`${percentual(r)}%`}}/></div><p className="muted">{percentual(r)}%</p>{pendentes(r,registros).length>0&&<p className="dev-dep-warning">Conclusão bloqueada · {pendentes(r,registros).length} pendente(s)</p>}<label>Mover para<select aria-label={`Situação de ${r.titulo}`} disabled={!podeEditar} value={r.status} onChange={e=>void mover(r,e.target.value as Status)}>{estados.map(v=><option key={v} disabled={v==='Concluído'&&pendentes(r,registros).length>0}>{v}</option>)}</select></label><button disabled={!podeEditar} onClick={()=>{setTipo('Todos');setStatus('Todos');setBusca('');setEdicao({...r});setVisao('Registros')}}>Editar</button></article>)}</section>})}</div></div></section>)}{! ['Resumo','Registros','Kanban'].includes(visao)&&<section className="panel dev-summary"><h2>{visao}</h2><p className="muted">Visualização em preparação. Os registros continuam disponíveis na aba Registros.</p><button onClick={()=>setVisao('Registros')}>Abrir registros</button></section>}</div>
}

function ChecklistRapido({registro,bloqueado,alternar}:{registro:Registro;bloqueado:boolean;alternar:(r:Registro,s:Subtarefa,l:Subtarefa[],v:string)=>Promise<void>}){
 const [dados,setDados]=useState<{lista:Subtarefa[];versao:string}|null>(null)
 const [falha,setFalha]=useState(false)
 const id=registro.id
 useEffect(()=>{
   let ativo=true
   let sequencia=0
   const ref=doc(colecao,id)
   const parar=onSnapshot(ref,{includeMetadataChanges:true},async pai=>{
     if(!ativo)return
     const atual=++sequencia
     setDados(null)
     if(!pai.exists()||pai.metadata.fromCache||pai.metadata.hasPendingWrites)return
     try{
       const snap=await getDocsFromServer(collection(ref,'subtarefas'))
       const lista=snap.docs.map(d=>({id:d.id,titulo:d.data().titulo as string,concluida:d.data().concluida as boolean}))
       if(lista.length>100||lista.some(x=>typeof x.titulo!=='string'||typeof x.concluida!=='boolean'))throw new Error('Checklist inválido')
       if(ativo&&atual===sequencia){setDados({lista,versao:JSON.stringify(pai.data().atualizadoEm)});setFalha(false)}
     }catch{if(ativo&&atual===sequencia)setFalha(true)}
   },()=>{sequencia++;if(ativo){setDados(null);setFalha(true)}})
   return ()=>{ativo=false;parar()}
 },[id])
 return <section className="dev-subtasks dev-quick"><h3>Subtarefas</h3>{falha?<p role="alert">Não foi possível carregar o checklist. Reabra a lista.</p>:!dados?<p className="muted">Carregando checklist…</p>:<><p className="muted">{dados.lista.filter(x=>x.concluida).length} de {dados.lista.length} concluídas</p><div className="dev-progress dev-mini-progress"><div style={{width:`${progressoSubs(dados.lista)}%`}}/></div><ul className="dev-checklist">{dados.lista.map(sub=><li className="dev-check-row" key={sub.id}><label className="dev-check-label"><input type="checkbox" checked={sub.concluida} disabled={bloqueado} onChange={()=>void alternar(registro,sub,dados.lista,dados.versao)}/><span className={sub.concluida?'dev-checked':''}>{sub.titulo}</span></label></li>)}</ul>{!dados.lista.length&&<p className="muted">Nenhuma subtarefa. Use Editar para adicionar.</p>}</>}</section>
}
