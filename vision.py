"""Local zero-shot car shortlist. No photos leave the computer."""
import sys, io, json, base64
from pathlib import Path
from PIL import Image, ImageOps
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer
Image.MAX_IMAGE_PIXELS=24000000
labels=['Ford GT40 Mark II classic 1960s racing car','BMW M4 Competition sports coupe','Bugatti Bolide hypercar','Lancia 037 Stradale classic rally car','Dodge Challenger American muscle car','Ferrari 599 GTO supercar','BMW X6 M SUV','ordinary passenger car','parked automobile','cat or dog','empty landscape','person in a room','phone or computer','food','text document or blank image','building','bicycle or motorcycle','artwork or abstract graphic']
opts=ort.SessionOptions()
opts.intra_op_num_threads=4
def session(kind):return ort.InferenceSession('weights/'+kind+'_model_quantized.onnx',sess_options=opts,providers=['CPUExecutionProvider'])
def unit(arr):return arr/np.maximum(np.linalg.norm(arr,axis=-1,keepdims=True),1e-9)
tok=Tokenizer.from_file('weights/tokenizer.json')
text=session('text')
vectors=[]
for prompt in ('a photo of a ','a close up of a ','a side view of a '):
 rows=[]
 for label in labels:
  ids=tok.encode(prompt+label).ids
  rows.append(text.run(None,{'input_ids':np.array([ids],np.int64)})[0][0])
 vectors.append(unit(np.array(rows)))
del text
vectors=unit(np.mean(vectors,axis=0))
model=session('vision')
def embed(photo):
 im=ImageOps.exif_transpose(Image.open(io.BytesIO(photo))).convert('RGB')
 views=[ImageOps.fit(im,(224,224),method=Image.Resampling.BICUBIC),ImageOps.pad(im,(224,224),method=Image.Resampling.BICUBIC,color='#47484b')]
 v=[]
 for im in views:
  a=np.asarray(im)/255.
  a=(a-[.48145466,.4578275,.40821073])/[.26862954,.26130258,.27577711]
  v.append(model.run(None,{'pixel_values':a.transpose(2,0,1)[None].astype('float32')})[0][0])
 return unit(np.mean(unit(np.array(v)),axis=0))
def ref(i,n):
 im=Image.open(f'public/images/{i}{n}.webp').convert('RGBA')
 dst=Image.new('RGB',im.size,(78,78,78));dst.paste(im,mask=im.getchannel('A'))
 b=io.BytesIO();dst.save(b,'JPEG');return embed(b.getvalue())
refs=unit(np.array([np.mean([ref(i,n) for n in ['side','hero']],axis=0) for i in range(7)]))
def predict(photo):
 if len(photo)>6500000:raise ValueError()
 v=embed(photo)
 scores=v@vectors.T
 best=scores[:7]+.105*(v@refs.T)
 found=bool(np.max(scores[:9])>np.max(scores[9:])-.008 and np.max(scores[:9])>.165)
 return dict(car=found,picks=np.argsort(-best)[:3].tolist())
if __name__=='__main__':
 for line in sys.stdin:
  try:print(json.dumps(predict(base64.b64decode(line))),flush=True)
  except Exception:print('{"error":"Could not read this photo. Try a JPEG or PNG."}',flush=True)

