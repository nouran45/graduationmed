import asyncio
import json
from datetime import datetime, timezone
from pathlib import Path
import subprocess
import sys
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from schemas.diabetes import AssessmentReport, Extraction
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from security import audit_events as audit
from database import history_collection
from security.identity import get_current_user
from security.rate_limit import rate_limit
from security.uploads import CONTENT_TYPE, read_upload_limited, sniff_type, validate_image_bytes
from services.diabetes_screening import Laboratory, Risk, interpret, score

class PrivateAssessmentRoute(APIRoute):
    def get_route_handler(self):
        handle = super().get_route_handler()
        async def private_handler(request):
            try:
                return await handle(request)
            except RequestValidationError:
                raise HTTPException(422, "Check the required fields, values, units and confirmation.") from None
        return private_handler

router=APIRouter(route_class=PrivateAssessmentRoute,prefix="/v2/assessments/diabetes", tags=["Diabetes"])
quota=Depends(rate_limit("predict","predict_per_minute",60))
worker_slots=asyncio.Semaphore(2)
LEGACY={"status":"Unavailable — unverified legacy assessment","schema_version":"legacy"}

def report(record):
    pred=record.get("prediction") or {}
    if not isinstance(pred,dict): pred={}
    return {"id":str(record["_id"]),"date":record.get("created_at"),"result":pred if pred.get("schema_version")=="diabetes-v2" else LEGACY}

def save(user,data,result,method,version):
    result.update(schema_version="diabetes-v2",method=method,guideline=version,confirmed=True)
    doc={"user_id":user["_id"],"type":"diabetes","created_at":datetime.now(timezone.utc),"inputs":data.model_dump(mode="json"),"prediction":result}
    history_collection.insert_one(doc)
    return report(doc)

@router.post("/laboratory",dependencies=[quota], response_model=AssessmentReport, response_model_exclude_none=True)
def laboratory(data:Laboratory,user=Depends(get_current_user)):
    try:
        return save(user,data,interpret(data),data.method,"ADA Standards of Care 2026, section 2")
    except Exception:
        raise HTTPException(500,"Unable to complete assessment.") from None

@router.post("/risk",dependencies=[quota], response_model=AssessmentReport, response_model_exclude_none=True)
def risk(data:Risk,user=Depends(get_current_user)):
    return save(user,data,score(data),"questionnaire","CDC Prediabetes Risk Test")

@router.get("/history", response_model=list[AssessmentReport], response_model_exclude_none=True)
def history(user=Depends(get_current_user)):
    rows=history_collection.find({"user_id":{"$in":[user["_id"],str(user["_id"])]},"type":"diabetes"}).sort("created_at",-1)
    reports = [report(r) for r in rows]
    audit.emit("history.read.allowed", outcome="success", resource_type="medical_history",
               target_relation="self", authorization_result="allowed", rule_id=audit.RULE_HISTORY,
               details={"record_count":len(reports)})
    return reports

@router.post("/extract",dependencies=[quota], response_model=Extraction)
async def extract(file:UploadFile=File(...),user=Depends(get_current_user)):
    try:
        data=await read_upload_limited(file,6*1024*1024)
        kind=sniff_type(data)
        if not kind or CONTENT_TYPE[kind]!=file.content_type:raise HTTPException(415,"Choose a PDF, PNG or JPEG report.")
        if kind!="pdf":validate_image_bytes(data)
    finally:
        await file.close()
    if worker_slots.locked():raise HTTPException(429,"Report readers are busy. Try again shortly.")
    async with worker_slots:
        try:
            proc = await asyncio.to_thread(subprocess.run,
                [sys.executable, "-B", str(Path(__file__).resolve().parents[1]/"services"/"diabetes_extraction.py")],
                input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=35, check=True)
        except (subprocess.TimeoutExpired, subprocess.CalledProcessError):
            raise HTTPException(422, "Cannot read this report. Enter measurements manually.")
        output = proc.stdout
        return {"measurements":json.loads(output),"confirmed":False}
