// Transformers.js 3.8.1 defaults to English if no language is supplied.
// Start with the initial decoder token alone, select a language from the
// first scores and finish the transcription in the same encoder pass.
export async function detectSpeech(recognizer,samples,separate=[]){
  const {model,processor,tokenizer}=recognizer
  const config=model.generation_config
  let language,confidence
  function prefix(ids,scores){
    const position=ids[0].length
    let token
    if(position===1){
      const entries=Object.entries(config.lang_to_id)
      const values=scores.data
      const [name,index]=entries.reduce((a,b)=>values[a[1]]>values[b[1]]?a:b)
      language=name.slice(2,-2)
      confidence=1/entries.reduce((sum,[,i])=>sum+Math.exp(values[i]-values[index]),0)
      token=index
    }else if(position===2){
      // Skip decoding words when a dedicated recognizer will handle them.
      token=separate.includes(language)?config.eos_token_id:config.task_to_id.transcribe
    }else if(position===3) token=config.no_timestamps_token_id
    else return scores
    scores.data.fill(-Infinity)
    scores.data[token]=0
    return scores
  }
  const {input_features}=await processor(samples)
  const output=await model.generate({
    inputs:input_features,decoder_input_ids:[config.decoder_start_token_id],
    logits_processor:[prefix],return_timestamps:false,max_new_tokens:128
  })
  const [text]=tokenizer.batch_decode(output,{skip_special_tokens:true})
  return {language,confidence,text:text.trim()}
}
