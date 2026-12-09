const encode=value=>btoa(String.fromCharCode(...new TextEncoder().encode(value)));
const folded=value=>{const words=[];let part='';for(const ch of String(value)){if(new TextEncoder().encode(part+ch).length>42){words.push('=?UTF-8?B?'+encode(part)+'?=');part='';}part+=ch;}if(part)words.push('=?UTF-8?B?'+encode(part)+'?=');return words.join('\r\n ');};
export function rawNamedMail(message){
 const boundary='swarm-'+crypto.randomUUID(),from=message.from,to=message.to;
 if(!/^[ -~]+$/.test(from.name)||/[\r\n]/.test(from.email+to+message.replyTo.email))throw Error('Invalid mail header');
 const quoted=from.name.replaceAll('\\','\\\\').replaceAll('"','\\"');
 const body=value=>encode(value).match(/.{1,76}/g)?.join('\r\n')||'';
 const headers=['From: "'+quoted+'" <'+from.email+'>','To: '+to,'Reply-To: '+folded(message.replyTo.name||'Client')+' <'+message.replyTo.email+'>','Subject: '+folded(message.subject),'Message-ID: <'+crypto.randomUUID()+'@'+from.email.split('@')[1]+'>','Date: '+new Date().toUTCString(),'MIME-Version: 1.0','Content-Type: multipart/alternative; boundary="'+boundary+'"'];
 return headers.join('\r\n')+'\r\n\r\n'+['text/plain','text/html'].map((type,i)=>'--'+boundary+'\r\nContent-Type: '+type+'; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n'+body(i?message.html:message.text)+'\r\n').join('')+'--'+boundary+'--\r\n';
}
export async function sendNamedLead(binding,message){const {EmailMessage}=await import('cloudflare:email');return binding.send(new EmailMessage(message.from.email,message.to,rawNamedMail(message)));}
