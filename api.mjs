import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";

const store=getStore({name:"yanker-membership",consistency:"strong"});
const ADMIN_USER=process.env.ADMIN_USER||"owner";
const ADMIN_PASSWORD=process.env.ADMIN_PASSWORD||"CHANGE_ME";
const SESSION_SECRET=process.env.SESSION_SECRET||"CHANGE_ME_SECRET";

const json=(statusCode,body)=>({statusCode,headers:{
  "content-type":"application/json; charset=utf-8",
  "cache-control":"no-store"
},body:JSON.stringify(body)});

async function read(k,f=[]){const v=await store.get(k,{type:"json"});return v??f}
async function write(k,v){await store.setJSON(k,v)}
function sign(p){
  const d=Buffer.from(JSON.stringify(p)).toString("base64url");
  const s=crypto.createHmac("sha256",SESSION_SECRET).update(d).digest("base64url");
  return d+"."+s;
}
function verify(t){
  try{
    const [d,s]=String(t||"").split(".");
    const e=crypto.createHmac("sha256",SESSION_SECRET).update(d).digest("base64url");
    if(!d||!s||s.length!==e.length||!crypto.timingSafeEqual(Buffer.from(s),Buffer.from(e)))return null;
    const p=JSON.parse(Buffer.from(d,"base64url").toString());
    return p.exp>Date.now()?p:null;
  }catch{return null}
}
function admin(e){
  const h=e.headers?.authorization||e.headers?.Authorization||"";
  const s=verify(h.startsWith("Bearer ")?h.slice(7):"");
  return s?.role==="owner"?s:null;
}

export async function handler(e){
  const a=e.queryStringParameters?.action||"";
  let b={};try{b=e.body?JSON.parse(e.body):{}}catch{return json(400,{ok:false,error:"JSON نامعتبر است."})}

  try{
    if(e.httpMethod==="POST"&&a==="login"){
      if(String(b.username||"").trim()!==ADMIN_USER||String(b.password||"")!==ADMIN_PASSWORD)
        return json(401,{ok:false,error:"نام کاربری یا رمز عبور اشتباه است."});
      return json(200,{ok:true,token:sign({
        role:"owner",username:ADMIN_USER,exp:Date.now()+12*60*60*1000
      })});
    }

    // Public: membership request.
    if(e.httpMethod==="POST"&&a==="request"){
      const name=String(b.name||"").trim();
      const username=String(b.username||"").trim();
      const discord=String(b.discord||"").trim();
      const reason=String(b.reason||"").trim();
      if(!name||!username||!discord||!reason)
        return json(400,{ok:false,error:"اطلاعات ضروری کامل نیست."});

      const requests=await read("requests",[]);
      const duplicate=requests.find(r=>r.username.toLowerCase()===username.toLowerCase()&&r.status==="pending");
      if(duplicate)return json(409,{ok:false,error:"شما یک درخواست در انتظار بررسی دارید."});

      const req={
        id:crypto.randomUUID(),name,username,discord,
        cityAge:Number(b.cityAge)||0,realAge:Number(b.realAge)||0,
        playtime:Number(b.playtime)||0,reason,status:"pending",
        createdAt:Date.now(),reviewedBy:null,reviewedAt:null
      };
      requests.unshift(req);await write("requests",requests);
      return json(201,{ok:true,request:req});
    }

    // Public member directory.
    if(e.httpMethod==="GET"&&a==="members"){
      return json(200,{ok:true,members:await read("members",[])});
    }

    const session=admin(e);
    if(!session)return json(401,{ok:false,error:"دسترسی مدیریت لازم است."});

    if(e.httpMethod==="GET"&&a==="requests")
      return json(200,{ok:true,requests:await read("requests",[])});

    if(e.httpMethod==="GET"&&a==="stats"){
      const rs=await read("requests",[]),ms=await read("members",[]);
      return json(200,{ok:true,stats:{
        totalRequests:rs.length,
        pending:rs.filter(x=>x.status==="pending").length,
        approved:rs.filter(x=>x.status==="approved").length,
        rejected:rs.filter(x=>x.status==="rejected").length,
        members:ms.length
      }});
    }

    if(e.httpMethod==="POST"&&a==="review"){
      const rs=await read("requests",[]);
      const r=rs.find(x=>x.id===String(b.id||""));
      if(!r)return json(404,{ok:false,error:"درخواست پیدا نشد."});
      if(r.status!=="pending")return json(409,{ok:false,error:"این درخواست قبلاً بررسی شده است."});

      const decision=b.decision==="approve"?"approved":b.decision==="reject"?"rejected":null;
      if(!decision)return json(400,{ok:false,error:"تصمیم نامعتبر است."});

      r.status=decision;r.reviewedBy=session.username;r.reviewedAt=Date.now();

      if(decision==="approved"){
        const members=await read("members",[]);
        if(!members.some(m=>m.username===r.username)){
          members.unshift({
            id:crypto.randomUUID(),name:r.name,username:r.username,
            discord:r.discord,rank:"Recruit",status:"online",
            joinedAt:Date.now(),sourceRequestId:r.id
          });
          await write("members",members);
        }
      }
      await write("requests",rs);
      return json(200,{ok:true,request:r});
    }

    if(e.httpMethod==="POST"&&a==="member-rank"){
      const members=await read("members",[]);
      const m=members.find(x=>x.id===String(b.id||""));
      if(!m)return json(404,{ok:false,error:"عضو پیدا نشد."});
      m.rank=String(b.rank||"Member");await write("members",members);
      return json(200,{ok:true,member:m});
    }

    if(e.httpMethod==="POST"&&a==="member-delete"){
      const members=await read("members",[]);
      const next=members.filter(x=>x.id!==String(b.id||""));
      if(next.length===members.length)return json(404,{ok:false,error:"عضو پیدا نشد."});
      await write("members",next);return json(200,{ok:true});
    }

    return json(404,{ok:false,error:"مسیر پیدا نشد."});
  }catch(err){
    console.error(err);return json(500,{ok:false,error:"خطای داخلی سرور."});
  }
}