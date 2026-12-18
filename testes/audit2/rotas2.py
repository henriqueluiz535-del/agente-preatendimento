import re
srv={}
for f in ['src/routes/crmApi.ts','src/routes/crmFinanceiro.ts','src/routes/crmEquipe.ts','src/routes/crmAsaas.ts','src/routes/crmInpi.ts','src/routes/crmConversas.ts','src/routes/crmMensalidades.ts']:
    for m in re.finditer(r"app\.(get|post|patch|delete|put)\('(/api/crm/[^']*)'",open(f,encoding='utf8').read()):
        srv[(m.group(1).upper(),m.group(2))]=f.split('/')[-1]
ui=open('src/routes/crmApp.ts',encoding='utf8').read()
# os <script> do CRM vivem numa template string: aspas escapadas \\' viram ' no JS servido
calls=[]
i=0
while True:
    i=ui.find("api('/api/crm/",i)
    if i<0: break
    j=i+4;dep=1;k=j
    while dep and k<len(ui):
        c=ui[k]
        if c=='(':dep+=1
        elif c==')':dep-=1
        k+=1
    arg=ui[j:k-1]
    # 1º argumento: até a vírgula de profundidade 0
    d=0;fim=len(arg)
    for n,c in enumerate(arg):
        if c in '([{':d+=1
        elif c in ')]}':d-=1
        elif c==',' and d==0: fim=n;break
    a1=arg[:fim]; opt=arg[fim+1:]
    # monta o caminho: literais ficam, expressões viram :p
    partes=re.split(r"('(?:[^'\\]|\\.)*')",a1)
    path=''
    for p in partes:
        p=p.strip()
        if not p or p=='+': continue
        if p.startswith("'"): path+=p[1:-1]
        else:
            ex=p.strip('+').strip()
            if ex: path+=':p'
    path=path.split('?')[0]
    met=(re.search(r"method:\s*'([A-Z]+)'",opt) or re.search(r"method:\s*([a-z]+\?'[A-Z]+':'[A-Z]+')",opt))
    mets=['GET']
    if met:
        g=met.group(1)
        mets=re.findall(r"[A-Z]+",g) if '?' in g else [g]
    for mm in mets: calls.append((mm,path))
    i=k
def casa(met,path):
    for (mm,rr) in srv:
        if mm!=met: continue
        rx='^'+re.sub(r':[a-zA-Z]+','[^/]+',re.escape(rr).replace('\\:',':'))+'$'
        rx='^'+re.sub(r':[a-zA-Z]+','[^/]+',rr)+'$'
        cand=path.replace(':p','X')
        if re.match(rx,cand): return rr
    return None
usadas=set();quebra=[]
for met,path in calls:
    r=casa(met,path)
    if r: usadas.add((met,r))
    else: quebra.append((met,path))
print('== Tela chama, servidor não tem (botão quebrado):')
for q in sorted(set(quebra)): print('  ',*q)
print('== Servidor tem, tela não chama (função sem botão?):')
for (met,r),f in sorted(srv.items()):
    if (met,r) not in usadas: print('  ',met,r,'('+f+')')
# botão que chama rota que não existe = falha da bateria (antes só aparecia no texto)
import sys
if quebra:
    print('FALHOU: a tela chama rota que o servidor não tem')
    sys.exit(1)
