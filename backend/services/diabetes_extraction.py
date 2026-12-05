"""Disposable offline PDF/OCR worker. Only matched laboratory lines leave the process."""
import io
import json
import os
from pathlib import Path
import re
import sys
from PIL import Image, ImageOps

TEST=re.compile(r"(?P<a1c>hb\s*a[1il]c|\ba1c\b|glyc(?:ated|osylated) h(?:ae|e)moglobin|السكر التراكمي)|(?P<glucose>fasting (?:plasma |blood )?(?:glucose|sugar)|random (?:plasma |blood )?(?:glucose|sugar)|\b(?:FPG|FBS|RPG|RBS|OGTT)\b|(?:plasma |blood )?glucose|سكر (?:صائم|عشوائي))",re.I)
UNIT=r"(?:mg\s*/\s*d[lL]|mmol\s*/\s*(?:mol|[lL])|%)"
NUMBER=r"\d+(?:[.,٫]\d+)?"
def extract_lines(text,page,quality):
    rows=[]
    for line in text.splitlines():
        match=TEST.search(line)
        if not match: continue
        # Prefer explicit specimen/test dates. Other dates may represent birth or printing.
        dates=re.findall(r"(?:test date|collection date|collected|تاريخ الفحص)\s*[:=]?\s*(\d{4}-\d{2}-\d{2})",text,re.I)
        distinct_dates=set(dates)
        tail=re.sub(r"\b\d{4}-\d{2}-\d{2}\b","",line[match.end():]).strip()
        ref=re.search(r"(?:reference|ref\.?\s*range|normal range)\s*[:=]?\s*(.*)|("+NUMBER+r"\s*[-–]\s*"+NUMBER+r")",tail,re.I)
        result=tail[:ref.start()] if ref else tail
        result=re.sub(r"\b75\s*[- ]?g\b|\b2\s*[- ]?(?:h|hr|hours?)\b","",result,flags=re.I)
        result=re.sub(r"\b(?:8|eight)\s*(?:hours?|hrs?|h)\b","",result,flags=re.I)
        nums=re.findall(NUMBER,result)
        units=re.findall(UNIT,result,re.I)
        unit_map={"mg/dl":"mg/dL","mmol/l":"mmol/L","mmol/mol":"mmol/mol","%":"%"}
        value=float(nums[0].replace(",",".").replace("٫",".")) if len(nums)==1 and not re.search(r"[<>≤≥]|[-−]\s*\d",result) else None
        unit=unit_map.get(re.sub(r"\s","",units[0]).lower()) if len(units)==1 else None
        # A fasting label alone does not establish eight hours without calories.
        context="random" if re.search(r"random|RBS|RPG|عشوائي",line,re.I) else "unknown"
        if re.search(r"75\s*[- ]?g",line,re.I) and re.search(r"2\s*[- ]?(?:h|hour)",line,re.I) and "ogtt" in line.lower():context="ogtt_75g_2h"
        if re.search(r"fasting|FPG|FBS|صائم",line,re.I) and re.search(r"\b(?:8|eight)\s*(?:h|hour)",line,re.I):
            context="fasting_8h"
        rows.append({"test":"a1c" if match.lastgroup=="a1c" else "plasma_glucose","value":value,"unit":unit,"context":context,"date":next(iter(distinct_dates)) if len(distinct_dates)==1 else None,"page":page,"evidence":line[:300],"reference_range":ref.group(0)[:100] if ref else None,"review_required":True,"ocr_quality":quality})
    return rows

def recognize(image):
    import tesserocr
    path=os.environ.get("TESSDATA_PREFIX",str(Path(sys.prefix)/"share"/"tessdata"))
    with tesserocr.PyTessBaseAPI(path=path,lang="eng+ara") as api:
        api.SetImage(ImageOps.exif_transpose(image).convert("RGB"))
        return api.GetUTF8Text(),api.MeanTextConf()

def extract(data):
    rows=[]
    if data.startswith(b"%PDF-"):
        import pypdfium2 as pdf
        with pdf.PdfDocument(data) as doc:
            if not 1<=len(doc)<=6:raise ValueError("page limit")
            for i,page in enumerate(doc):
                textpage=page.get_textpage()
                try:
                    if textpage.count_chars()>100000:raise ValueError("text limit")
                    text=textpage.get_text_bounded()
                finally:
                    textpage.close()
                quality=None
                if not TEST.search(text):
                    width,height=page.get_size()
                    if min(width,height)<=0 or max(width,height)>3000:raise ValueError("page dimensions")
                    scale=min(2.5,2200/max(width,height))
                    text,quality=recognize(page.render(scale=scale).to_pil())
                rows.extend(extract_lines(text,i+1,quality))
    else:
        with Image.open(io.BytesIO(data)) as im:
            if im.width*im.height>12000000:raise ValueError("pixel limit")
            text,quality=recognize(im)
            rows=extract_lines(text,1,quality)
    for row in rows:
        row["duplicate"]=sum(other["test"]==row["test"] and other["context"]==row["context"] for other in rows)>1
    return rows[:24]

if __name__=="__main__":
    try:
        if sys.platform.startswith("linux"):
            import resource
            resource.setrlimit(resource.RLIMIT_AS,(1024**3,1024**3))
        print(json.dumps(extract(sys.stdin.buffer.read(6*1024*1024+1))))
    except Exception:
        sys.exit(2)
