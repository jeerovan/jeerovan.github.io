import {ort} from '../shared/ort-files.mjs'

export const stems=['vocals','drums','bass','other']
export const names={vocals:'Vocals',drums:'Drums',bass:'Bass',other:'Other instruments',instrumental:'Instrumental'}
const base='https://huggingface.co/Best-Practice/spleeter-4stems-onnx/resolve/486643021f18a4d057d282fff1d11b89a30e9887/'
const networks=[
  ['vocals',19714141,'db47148ab1c52709ce694893f532c91abfe3edc4d46238939570e036a22878ca'],
  ['drums',19714140,'7ae4002e5633634674f74dc3356d5875b0da894d59ce0f60e844bb8f9cb8aa92'],
  ['bass',19714139,'ba4c4949a27222492cca49859901a873b4b71461dc48c7c5a51f93d31eb11f55'],
  ['other',19714140,'3cc59116cb7195946ab9596d8ca25984d09c0f8a70db8cf85d063132f97bc61d']
]
export const files=[...ort,...networks.map(row=>[...row,base+row[0]+'.fp16.onnx'])]
