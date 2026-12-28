cd /tmp/w/o; for k in der izq fre atr; do OMP_NUM_THREADS=1 python3 /tmp/w/flujo.py $k & done; wait
python3 -c "
from PIL import Image
c=Image.new('RGB',(1983,1400))
for i,k in enumerate(['der','izq']): c.paste(Image.open(f'mz-{k}.png').resize((1983,455)),(0,i*457))
c.paste(Image.open('mz-fre.png').resize((450,478)),(0,915));c.paste(Image.open('mz-atr.png').resize((450,478)),(460,915));c.paste(Image.open('s-fre.png').resize((450,478)),(920,915));c.paste(Image.open('s-atr.png').resize((450,478)),(1380,915));c.save('mz.png')"
