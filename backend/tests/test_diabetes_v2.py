"""All reports and identities in these tests are synthetic."""
import io
import pytest
from PIL import Image, ImageDraw, ImageFont
from services.diabetes_screening import Laboratory, Risk, interpret, score
from services.diabetes_extraction import extract_lines
from tests.conftest import auth

ROOT="/v2/assessments/diabetes"
COMMON=dict(adult=True, pregnant=False, diagnosed=False, confirmed=True)
def lab(value=12,unit="%",test="a1c",context="unknown"):
    return dict(**COMMON,method="manual",a1c_reliable="yes",measurements=[dict(value=value,unit=unit,test=test,context=context)])
def risk():
    return dict(**COMMON,age=78,sex="female",height_cm=160,weight_kg=128,asian=False,family=False,high_bp=True,active=False,gestational=False)

@pytest.mark.parametrize("unit,context,edge1,edge2",[("%","unknown",5.7,6.5),("mmol/mol","unknown",39,48),("mg/dL","fasting_8h",100,126),("mmol/L","fasting_8h",5.6,7),("mg/dL","ogtt_75g_2h",140,200),("mmol/L","ogtt_75g_2h",7.8,11.1)])
def test_boundaries(unit,context,edge1,edge2):
    for value,expected in [(edge1-.01,"Below"),(edge1,"Within prediabetes"),(edge2-.01,"Within prediabetes"),(edge2,"Within diabetes")]:
        data=lab(value,unit,"a1c" if context=="unknown" else "plasma_glucose",context)
        assert interpret(Laboratory(**data))["status"].startswith(expected)

def test_scoring_and_applicability():
    result=score(Risk(**risk()))
    assert (result["bmi"],result["score"],result["threshold"])==(50,8,5)
    assert "score" not in score(Risk(**{**risk(),"pregnant":True}))
    assert interpret(Laboratory(**{**lab(),"a1c_reliable":"unknown"}))["status"]=="Clinical review needed"
    assert interpret(Laboratory(**lab(3,"mmol/L","plasma_glucose","random")))["status"].startswith("Low glucose")

def test_parser_does_not_invent_missing_values():
    assert not extract_lines("Platelets 400",1,None)
    rows=extract_lines("HbA1c 12\nFPG reference 70-99 mg/dL\nFPG 140 mg/dL",1,30)
    assert rows[0]["unit"] is None and rows[1]["value"] is None
    assert rows[2]["value"]==140 and rows[2]["context"]=="unknown"

def pdf_text():
    stream=b"BT /F1 18 Tf 40 700 Td (HbA1c 12 %  reference 4-6 %) Tj ET"
    objects=[b"<< /Type /Catalog /Pages 2 0 R >>",b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",b"<< /Length "+str(len(stream)).encode()+b" >>\nstream\n"+stream+b"\nendstream"]
    data=b"%PDF-1.4\n"; offsets=[]
    for i,obj in enumerate(objects,1):
        offsets.append(len(data));data+=f"{i} 0 obj\n".encode()+obj+b"\nendobj\n"
    start=len(data)
    return data+b"xref\n0 6\n0000000000 65535 f \n"+b"".join(f"{n:010} 00000 n \n".encode() for n in offsets)+f"trailer << /Size 6 /Root 1 0 R >>\nstartxref\n{start}\n%%EOF".encode()

def raster(fmt):
    im=Image.new("RGB",(1400,400),"white")
    try: font=ImageFont.truetype("arial.ttf",42)
    except OSError: font=ImageFont.load_default(size=42)
    draw=ImageDraw.Draw(im);draw.text((35,60),"Synthetic report",font=font,fill="black")
    draw.text((35,150),"Random glucose 140 mg/dL",font=font,fill="black")
    output=io.BytesIO();im.save(output,format=fmt);return output.getvalue()

@pytest.mark.parametrize("fmt,mime", [("digital","application/pdf"),("PDF","application/pdf"),("JPEG","image/jpeg"),("PNG","image/png")])
def test_extraction_api(client,fmt,mime):
    h,_=auth(client,"review@example.com")
    data=pdf_text() if fmt=="digital" else raster(fmt)
    r=client.post(ROOT+"/extract",headers=h,files={"file":("test",data,mime)})
    assert r.status_code==200,r.text
    m=r.json()["measurements"][0]
    assert (m["value"],m["unit"])==((12,"%") if fmt=="digital" else (140,"mg/dL"))
    assert client.get(ROOT+"/history",headers=h).json()==[]

def test_regression_and_history(client):
    h,_=auth(client,"first@example.com");other,_=auth(client,"second@example.com")
    data=lab();data["measurements"]+=lab(140,"mg/dL","plasma_glucose")["measurements"]
    r=client.post(ROOT+"/laboratory",headers=h,json=data)
    assert r.status_code==200,r.text
    rows=r.json()["result"]["measurements"]
    assert "diabetes screening range" in rows[0]["interpretation"] and "Markedly" in rows[0]["attention"]
    assert "Insufficient" in rows[1]["interpretation"] and "probability" not in r.text
    assert client.post(ROOT+"/risk",headers=h,json=risk()).json()["result"]["score"]==8
    assert len(client.get(ROOT+"/history",headers=h).json())==2
    assert client.get(ROOT+"/history",headers=other).json()==[]
    assert client.get(ROOT+"/history").status_code==401
    assert client.post(ROOT+"/laboratory",headers=h,json={**data,"confirmed":False}).status_code==422
    assert client.post(ROOT+"/extract",headers=h,files={"file":("bad.png",b"unreadable","image/png")}).status_code==415
    assert client.post(ROOT+"/extract",headers=h,files={"file":("broken.pdf",b"%PDF-broken","application/pdf")}).status_code==422

def test_arabic_labels_dates_and_duplicate_review():
    rows=extract_lines("Test date: 2026-01-15\nالسكر التراكمي ١٢ %\nFasting glucose 8 hours 140 mg/dL",1,72)
    assert rows[0]["value"]==12 and rows[0]["date"]=="2026-01-15"
    assert rows[1]["context"]=="fasting_8h"

def test_retired_model_and_uploaded_confirmation(client):
    h,_=auth(client,"legacy@example.com")
    old=dict(age=78,bmi=50,hypertension=1,heart_disease=1,smoking_history="ever",gender="female",HbA1c_level=12,blood_glucose_level=140)
    assert client.post("/predict-diabetes",headers=h,json=old).status_code==410
    assert client.get(ROOT+"/history",headers=h).json()==[]
    draft=client.post(ROOT+"/extract",headers=h,files={"file":("synthetic.pdf",pdf_text(),"application/pdf")}).json()["measurements"][0]
    data=lab(draft["value"],draft["unit"])
    data["method"]="uploaded"
    result=client.post(ROOT+"/laboratory",headers=h,json=data).json()["result"]
    assert result["confirmed"] and result["method"]=="uploaded"
    assert result["measurements"][0]["converted_value"]==12

def test_conversion_and_multiple_findings():
    data=lab(48,"mmol/mol")
    data["measurements"]+=lab(7,"mmol/L","plasma_glucose","fasting_8h")["measurements"]
    rows=interpret(Laboratory(**data))["measurements"]
    assert abs(rows[0]["converted_value"]-6.54)<0.01
    assert abs(rows[1]["converted_value"]-126.11)<0.01

def test_blank_and_unrelated_reports(client):
    h,_=auth(client,"emptyreport@example.com")
    im=Image.new("RGB",(800,200),"white")
    for content in ("","CBC Platelets 250"):
        ImageDraw.Draw(im).text((40,40),content,fill="black")
        out=io.BytesIO();im.save(out,"PNG")
        res=client.post(ROOT+"/extract",headers=h,files={"file":("sample.png",out.getvalue(),"image/png")})
        assert res.status_code==200 and res.json()["measurements"]==[]

def test_score_boundaries_and_ancestry():
    data={**risk(),"age":60,"weight_kg":64,"height_cm":160,"high_bp":False,"active":True}
    assert score(Risk(**data))["score"]==3+1
    assert score(Risk(**{**data,"family":True}))["score"]==5
    data.update(height_cm=200,weight_kg=92,asian=True)
    assert score(Risk(**data))["contributions"]["BMI"]==1
    assert score(Risk(**{**data,"asian":False}))["contributions"]["BMI"]==0

def test_rotated_compressed_synthetic_photo():
    from PIL import ImageFilter
    from services.diabetes_extraction import extract
    im=Image.new("RGB",(1450,640),"#efede7")
    draw=ImageDraw.Draw(im)
    try:font=ImageFont.truetype("arial.ttf",44)
    except OSError:font=ImageFont.load_default(size=44)
    for i,line in enumerate(["Synthetic laboratory report","HbA1c 12 %     Reference 4-6 %","Random glucose 140 mg/dL","Platelets 250"]):
        draw.text((65,45+i*112),line,font=font,fill="#25282a")
    photo=im.rotate(2,fillcolor="#ddd").filter(ImageFilter.GaussianBlur(.6))
    buf=io.BytesIO();photo.save(buf,"JPEG",quality=75)
    rows=extract(buf.getvalue())
    assert [(r["value"],r["unit"]) for r in rows]==[(12,"%"),(140,"mg/dL")]
    assert rows[0]["reference_range"] and all(r["review_required"] for r in rows)


def test_legacy_scalar_does_not_break_either_history(client):
    import database
    from datetime import datetime, timezone
    headers, uid = auth(client, "synthetic.history@example.com")
    database.history_collection.insert_one({"user_id": uid, "type": "diabetes", "prediction": "old result",
                                            "created_at": datetime.now(timezone.utc)})
    assert client.get(ROOT+"/history", headers=headers).json()[0]["result"]["schema_version"] == "legacy"
    dashboard = client.get("/dashboard-history", headers=headers).json()
    assert dashboard[0]["prediction"]["schema_version"] == "legacy"
    assert dashboard[0]["created_at"]

