const recruitment=/(?:өтінім|тіркел|анкет|заявк|регистрац|подключ|активац|#drivers|жүргізуші[^\n.!?]{0,60}қосыл|(?:Zakup|Закуп)[^\n.!?]{0,12}қосыл)/iu;
export function assertDriverAdvice(info){
 const id=info.topicId||info.id||'';
 if(info.audience!=='driver'&&!/^campaign-driver-/.test(id))return;
 const text=[info.title,info.description,...(info.scenes||[]).flatMap(s=>[s.headline,s.body,s.action,s.narration]),...Object.values(info.captions||{})].filter(Boolean).join('\n');
 if(recruitment.test(text))throw new Error('Driver recruitment content is retired; generate delivery advice before publishing');
}
