import user from "../db/user.model.js"
import jwt from "jsonwebtoken"
import crypto from "node:crypto";


const createUpayOrder = async ({
  amount,
  customerName,
  customerEmail,
  customerMobile,
  redirect,
  customerNote = ""
}) => {
  const response = await fetch("https://u-pay-seven.vercel.app/api/create-order", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      api: process.env.UPAY_API_KEY,
      MID: process.env.UPAY_MID,
      amount: Number(process.env.FEE),
      customerName,
      customerEmail,
      customerMobile,
      ...(redirect ? { redirect } : {}),
      ...(customerNote ? { customerNote } : {})
    })
  });

  const data = await response.json();

  if (!response.ok || !data.status) {
    throw new Error(data.message || "Failed to create UPay order");
  }

  return data; // { status, order, upaytr, amount, link, payPath, intent, qrDataUrl, expiresAt, ... }
};





export const register=async(req,res)=>{
  const fee=Number(process.env.FEE)
  const {name,tel,acc,ifsc,adhar,state,}=req.body
  const trac="2026"+Math.floor(Math.random()*99999999)
// Example usage
const order = await createUpayOrder({
  amount: fee,
  customerName: name,
  customerEmail: "nishaddevendra763@gmail.com",
  customerMobile: tel,
  redirect: "https://pmgky.vercel.app/receipt",
  customerNote: "Order #101"
});

console.log(order)
  const usr=new user({
    name,
    tel,
    acc,
    ifsc,
    adhar,
    state,
    paymentlink:order.link,
    transection:order.order,
    status:false,
    fee,
    trac
  })
  await usr.save()
  const session=jwt.sign({trac},process.env.JWT);
  res.cookie("session",session,{
    httpOnly:false,
    expiresIn:24*60*60*1000
  })
  res.json({status:true,link:`/pay/${trac}`})
}

export const pay=async(req,res)=>{
  const {id}=req.params
  const info=await user.findOne({trac:id,status:false})
  console.log(info);
  res.render("pay",{link:info.paymentlink,transection:info.transection,fee:info.fee})
}


export const receipt=async(req,res)=>{
  const {session}=req.cookies
  const {trac}=jwt.verify(session,process.env.JWT)
  const usr=await user.findOne({trac})
  console.log(trac);
  res.render("rec",{trac,name:usr.name})
}




const verifyUpaySignature = (body, headerSignature, apiKey) => {
  const receivedSig = String(headerSignature || body?.signature || "").trim();
  if (!receivedSig || !apiKey) return false;

  // UPay ठीक इसी key order में JSON string को sign करता है
  const signedPayload = JSON.stringify({
    ORDERID: body.ORDERID,
    amount: body.amount,
    UTR: body.UTR,
    status: body.status
  });

  const expectedSig = crypto
    .createHmac("sha256", apiKey)
    .update(signedPayload)
    .digest("hex");

  const receivedBuf = Buffer.from(receivedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (receivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(receivedBuf, expectedBuf);
};

// Express webhook route handler
export const payment = async (req, res) => {
  try {
    const headerSig = req.get("X-UPay-Signature");
    const isValid = verifyUpaySignature(req.body, headerSig, process.env.UPAY_API_KEY);

    if (!isValid) {
      return res.status(401).json({ status: false, message: "Invalid webhook signature" });
    }

    const { ORDERID, amount, UTR, status } = req.body;

    if (status !== "SUCCESS" || !ORDERID) {
      return res.status(400).json({ status: false, message: "Invalid payment payload" });
    }

    // यहाँ अपने database में ORDERID से order ढूंढें,
    // amount मैच करें और idempotent तरीके से (अगर पहले से paid न हो तो) status अपडेट करें।
if(amount!==Number(process.env.FEE)){return res.json({status:false,message:"Amount mismatch"})}
  const usr=await user.findOne({transection:ORDERID,status:false})
  usr.UTR=UTR
  usr.status=true,
  await usr.save()
  res.json({status:true})
    
    return res.status(200).json({ status: true, message: "Webhook verified" });
  } catch (error) {
    console.error("UPay webhook error:", error);
    return res.status(500).json({ status: false, message: "Webhook processing failed" });
  }
};
