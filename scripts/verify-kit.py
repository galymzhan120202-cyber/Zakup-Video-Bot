import sys,json,pathlib,hashlib
root=pathlib.Path(sys.argv[1])
expected={x+'-'+lang for x in ['order','delivery','compare','shops','cement','putty','glue'] for lang in ['kk','ru']}
dirs={p.name:p for p in root.iterdir() if p.is_dir()}
assert set(dirs)==expected,'Missing or extra video topics'
for name,d in dirs.items():
 m=json.loads((d/'metadata.json').read_text())
 assert m['status']=='complete' and m['narration']=='gemini-tts',name
 assert (m['width'],m['height'],m['fps'])==(1080,1920,30),name
 assert hashlib.sha256((d/'video.mp4').read_bytes()).hexdigest()==m['sha256'],name
 for platform in ['instagram','tiktok','youtube']:
  caption=(d/(platform+'-caption.txt')).read_text()
  for url in ['https://prozakup.com.kz/','https://apps.apple.com/kz/app/zakup-kz/id6771825532','https://play.google.com/store/apps/details?id=kz.zakup.app']:
   assert url in caption,(name,platform,url)
 for f in ['captions.srt','narration.txt','storyboard.png','thumbnail.png']:
  assert (d/f).stat().st_size>0,(name,f)
print('Verified 14 narrated Full HD videos, hashes, creative files and 42 captions with website + app links.')
