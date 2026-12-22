# One HTML file out of the build
import re,glob
d='/tmp/pv/dist/';h=open(d+'index.html').read()
js=re.search(r'<script type="module"[^>]*src="\./([^"]+)"></script>',h);css=re.search(r'<link rel="stylesheet"[^>]*href="\./([^"]+)">',h)
J=open(d+js[1]).read().replace('</script','<\\/script').replace('<!--','\\x3C!--');C=open(d+css[1]).read()
h=h.replace(js[0],'').replace(css[0],'<style>'+C+'</style>').replace('</body>','<script type="module">'+J+'</script></body>')
open(d+'index.html','w').write(h);print(len(h)/1e6,'MB',re.findall(r'url\((?!data:)[^)]{0,60}\)',C)[:5])
h=h.replace('</title>','</title>\n<script>'+open(__file__.replace('inline.py','storage.js')).read()+'</script>',1)
open(d+'index.html','w').write(h)
# The host refuses a literal replacement character; the escape means the same in JS
h=h.replace('\ufffd','\\ufffd')
open(d+'index.html','w').write(h)
