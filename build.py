import json,os
d=os.path.dirname(os.path.abspath(__file__))
h=open(os.path.join(d,'app','index.html'),encoding='utf-8').read()
shim=open(os.path.join(d,'src','shim.js'),encoding='utf-8').read()
h=h.replace('<script>','<script>'+shim+'</script>\n<script>',1)
w=open(os.path.join(d,'src','worker.js'),encoding='utf-8').read().replace('__HTML__',json.dumps(h,ensure_ascii=False))
os.makedirs(os.path.join(d,'dist'),exist_ok=True)
open(os.path.join(d,'dist','worker.js'),'w',encoding='utf-8').write(w)
print('built',len(w))
