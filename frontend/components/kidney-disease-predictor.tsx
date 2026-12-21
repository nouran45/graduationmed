"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Progress } from "@/components/ui/progress";
import { AlertTriangle, CheckCircle, Heart, Activity } from "lucide-react";

interface KidneyData {
  age: number;
  bloodPressure: number;
  specificGravity: number;
  albumin: number;
  sugar: number;
  bloodGlucoseRandom: number;
  bloodUrea: number;
  serumCreatinine: number;
  sodium: number;
  potassium: number;
  hemoglobin: number;
  packedCellVolume: number;
  whiteBloodCellCount: number;
  redBloodCellCount: number;
  hypertension: string;
  diabetes: string;
  anemia: string;
  pedalEdema: string;
  redBloodCells: string;
  pusCell: string;
  pusCellClumps: string;
  bacteria: string;
  coronaryArteryDisease: string;
  appetite: string;
}

interface RiskResult {
  riskLevel: "Low" | "Moderate" | "High";
  riskPercentage: number;
  recommendations: string[];
  riskFactors: string[];
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000";

export function KidneyDiseasePredictor() {
  const [formData, setFormData] = useState<KidneyData>({
    age: 45,
    bloodPressure: 80,
    specificGravity: 1.02,
    albumin: 1,
    sugar: 0,
    bloodGlucoseRandom: 100,
    bloodUrea: 40,
    serumCreatinine: 1.2,
    sodium: 137,
    potassium: 4.5,
    hemoglobin: 13.5,
    packedCellVolume: 40,
    whiteBloodCellCount: 9000,
    redBloodCellCount: 4.8,
    hypertension: "",
    diabetes: "",
    anemia: "",
    pedalEdema: "",
    redBloodCells: "normal",
    pusCell: "normal",
    pusCellClumps: "notpresent",
    bacteria: "notpresent",
    coronaryArteryDisease: "no",
    appetite: "good",
  });

  const [result, setResult] = useState<RiskResult | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateFormData = (field: keyof KidneyData, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const toPercent = (value: any) => {
    const n = Number(value ?? 0);
    if (!Number.isFinite(n)) return 0;
    return n <= 1 ? n * 100 : n;
  };

  const getRiskColor = (level: string) => {
    switch (level) {
      case "Low": return "text-green-600";
      case "Moderate": return "text-yellow-600";
      case "High": return "text-red-600";
      default: return "text-gray-600";
    }
  };

  const getRiskIcon = (level: string) => {
    switch (level) {
      case "Low": return <CheckCircle className="h-6 w-6 text-green-600" />;
      case "Moderate": return <AlertTriangle className="h-6 w-6 text-yellow-600" />;
      case "High": return <AlertTriangle className="h-6 w-6 text-red-600" />;
      default: return <Activity className="h-6 w-6 text-gray-600" />;
    }
  };

  const handleCalculate = async () => {
    setError(null);
    setResult(null);

    // التحقق من إدخال الحقول المطلوبة
    if (!formData.hypertension || !formData.diabetes || !formData.anemia || !formData.pedalEdema) {
      setError("من فضلك كمّل كل البيانات المطلوبة.");
      return;
    }

    try {
      setIsCalculating(true);

      // Get JWT token
      const token = localStorage.getItem("access_token") || "";

      if (!token) {
        setError("أنت مش مسجّل الدخول. من فضلك سجّل دخولك الأول.");
        return;
      }

      // Build payload using the UCI kidney feature names accepted by the backend.
      // These names match the Phase 6 model metadata and the existing KidneyDiseaseInput aliases.
      const payload = {
        age: Number(formData.age),
        bp: Number(formData.bloodPressure),
        sg: Number(formData.specificGravity),
        al: Number(formData.albumin),
        su: Number(formData.sugar),
        rbc: formData.redBloodCells,
        pc: formData.pusCell,
        pcc: formData.pusCellClumps,
        ba: formData.bacteria,
        bgr: Number(formData.bloodGlucoseRandom),
        bu: Number(formData.bloodUrea),
        sc: Number(formData.serumCreatinine),
        sod: Number(formData.sodium),
        pot: Number(formData.potassium),
        hemo: Number(formData.hemoglobin),
        pcv: Number(formData.packedCellVolume),
        wc: Number(formData.whiteBloodCellCount),
        rc: Number(formData.redBloodCellCount),
        htn: formData.hypertension === "yes" ? "yes" : "no",
        dm: formData.diabetes === "yes" ? "yes" : "no",
        cad: formData.coronaryArteryDisease === "yes" ? "yes" : "no",
        appet: formData.appetite,
        pe: formData.pedalEdema === "yes" ? "yes" : "no",
        ane: formData.anemia === "yes" ? "yes" : "no",
      };

      // Correct API endpoint (remove /api prefix)
      const res = await fetch(`${API_BASE.replace(/\/$/, "")}/predict-kidney`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorText = await safeText(res);
        throw new Error(errorText || `فشل التقييم (${res.status})`);
      }

      const data = await res.json();

      // Backend may return probabilities as decimals (0.73) or percentages (73).
      const ckdPercent = toPercent(data.probability_ckd ?? data.all_probabilities?.CKD ?? 0);

      const mapped: RiskResult = {
        riskLevel: data.risk_level ?? (data.has_kidney_disease ? "High" : (ckdPercent >= 25 ? "Moderate" : "Low")),
        riskPercentage: Math.round(ckdPercent),
        recommendations: data.recommendations ?? [],
        riskFactors: [],
      };

      setResult(mapped);
    } catch (e: any) {
      setError(e?.message || "مش قادرين نحسب مستوى الخطر دلوقتي. حاول تاني.");
    } finally {
      setIsCalculating(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4">
      <Card className="shadow-sm">
        <CardHeader className="text-center">
          <CardTitle className="flex items-center justify-center gap-2 text-2xl">
            <Heart className="h-6 w-6 text-primary" />
            تقييم خطر الإصابة بأمراض الكلى
          </CardTitle>
          <p className="mx-auto max-w-2xl text-sm text-gray-600">
            من فضلك أدخل البيانات التالية عشان نقدر نقيّم احتمالية الإصابة بأمراض الكلى بشكل شامل.
          </p>
        </CardHeader>

        <CardContent className="space-y-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
            {/* العمود الشمال */}
            <div className="space-y-6">
              <section className="rounded-xl border bg-white p-4 shadow-sm">
                <h3 className="mb-4 text-base font-semibold text-secondary">البيانات الأساسية</h3>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>العمر: {formData.age} سنة</Label>
                    <Slider
                      value={[formData.age]}
                      onValueChange={([v]) => updateFormData("age", v)}
                      min={1}
                      max={100}
                      step={1}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="bloodPressure">ضغط الدم (mmHg)</Label>
                    <Input
                      id="bloodPressure"
                      type="number"
                      value={formData.bloodPressure}
                      onChange={(e) => updateFormData("bloodPressure", parseFloat(e.target.value))}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="specificGravity">الكثافة النوعية للبول (Specific Gravity)</Label>
                    <Select
                      value={formData.specificGravity.toString()}
                      onValueChange={(v) => updateFormData("specificGravity", parseFloat(v))}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="اختار القيمة" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1.005">1.005</SelectItem>
                        <SelectItem value="1.010">1.010</SelectItem>
                        <SelectItem value="1.015">1.015</SelectItem>
                        <SelectItem value="1.020">1.020</SelectItem>
                        <SelectItem value="1.025">1.025</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </section>

              <section className="rounded-xl border bg-white p-4 shadow-sm">
                <h3 className="mb-4 text-base font-semibold text-secondary">مؤشرات وظائف الكلى والكيمياء الحيوية</h3>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>الألبومين: {formData.albumin}</Label>
                    <Slider value={[formData.albumin]} onValueChange={([v]) => updateFormData("albumin", v)} min={0} max={5} step={1} />
                  </div>

                  <div className="space-y-2">
                    <Label>السكر: {formData.sugar}</Label>
                    <Slider value={[formData.sugar]} onValueChange={([v]) => updateFormData("sugar", v)} min={0} max={5} step={1} />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="bloodGlucose">سكر الدم العشوائي (mg/dL)</Label>
                    <Input
                      id="bloodGlucose"
                      type="number"
                      value={formData.bloodGlucoseRandom}
                      onChange={(e) => updateFormData("bloodGlucoseRandom", parseFloat(e.target.value))}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="bloodUrea">يوريا الدم (mg/dL)</Label>
                    <Input
                      id="bloodUrea"
                      type="number"
                      value={formData.bloodUrea}
                      onChange={(e) => updateFormData("bloodUrea", parseFloat(e.target.value))}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="serumCreatinine">كرياتينين الدم (mg/dL)</Label>
                    <Input
                      id="serumCreatinine"
                      type="number"
                      value={formData.serumCreatinine}
                      onChange={(e) => updateFormData("serumCreatinine", parseFloat(e.target.value))}
                    />
                  </div>
                </div>
              </section>

              <section className="rounded-xl border bg-white p-4 shadow-sm">
                <h3 className="mb-4 text-base font-semibold text-secondary">الأملاح ومكونات الدم</h3>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="sodium">الصوديوم (mEq/L)</Label>
                    <Input id="sodium" type="number" value={formData.sodium} onChange={(e) => updateFormData("sodium", parseFloat(e.target.value))} />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="potassium">البوتاسيوم (mEq/L)</Label>
                    <Input id="potassium" type="number" value={formData.potassium} onChange={(e) => updateFormData("potassium", parseFloat(e.target.value))} />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="hemoglobin">الهيموجلوبين (g/dL)</Label>
                    <Input id="hemoglobin" type="number" value={formData.hemoglobin} onChange={(e) => updateFormData("hemoglobin", parseFloat(e.target.value))} />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="packedCellVolume">حجم خلايا الدم المكدسة (PCV)</Label>
                    <Input id="packedCellVolume" type="number" value={formData.packedCellVolume} onChange={(e) => updateFormData("packedCellVolume", parseFloat(e.target.value))} />
                  </div>
                </div>
              </section>
            </div>

            {/* العمود اليمين */}
            <div className="space-y-6">
              <section className="rounded-xl border bg-white p-4 shadow-sm">
                <h3 className="mb-4 text-base font-semibold text-secondary">عدد خلايا الدم</h3>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="wbc">عدد كرات الدم البيضاء (cells/cumm)</Label>
                    <Input id="wbc" type="number" value={formData.whiteBloodCellCount} onChange={(e) => updateFormData("whiteBloodCellCount", parseFloat(e.target.value))} />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="rbcCount">عدد كرات الدم الحمراء (millions/cmm)</Label>
                    <Input id="rbcCount" type="number" value={formData.redBloodCellCount} onChange={(e) => updateFormData("redBloodCellCount", parseFloat(e.target.value))} />
                  </div>
                </div>
              </section>

              <section className="rounded-xl border bg-white p-4 shadow-sm">
                <h3 className="mb-4 text-base font-semibold text-secondary">التاريخ المرضي</h3>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="hypertension">ارتفاع ضغط الدم *</Label>
                    <Select value={formData.hypertension} onValueChange={(v) => updateFormData("hypertension", v)}>
                      <SelectTrigger><SelectValue placeholder="اختار الإجابة" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="yes">نعم</SelectItem>
                        <SelectItem value="no">لا</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="diabetes">مرض السكري *</Label>
                    <Select value={formData.diabetes} onValueChange={(v) => updateFormData("diabetes", v)}>
                      <SelectTrigger><SelectValue placeholder="اختار الإجابة" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="yes">نعم</SelectItem>
                        <SelectItem value="no">لا</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="anemia">الأنيميا (فقر الدم) *</Label>
                    <Select value={formData.anemia} onValueChange={(v) => updateFormData("anemia", v)}>
                      <SelectTrigger><SelectValue placeholder="اختار الإجابة" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="yes">نعم</SelectItem>
                        <SelectItem value="no">لا</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="pedalEdema">تورّم القدمين *</Label>
                    <Select value={formData.pedalEdema} onValueChange={(v) => updateFormData("pedalEdema", v)}>
                      <SelectTrigger><SelectValue placeholder="اختار الإجابة" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="yes">نعم</SelectItem>
                        <SelectItem value="no">لا</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="coronaryArteryDisease">مرض الشريان التاجي</Label>
                    <Select value={formData.coronaryArteryDisease} onValueChange={(v) => updateFormData("coronaryArteryDisease", v)}>
                      <SelectTrigger><SelectValue placeholder="اختار الإجابة" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="yes">نعم</SelectItem>
                        <SelectItem value="no">لا</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="appetite">الشهية</Label>
                    <Select value={formData.appetite} onValueChange={(v) => updateFormData("appetite", v)}>
                      <SelectTrigger><SelectValue placeholder="اختار الإجابة" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="good">جيدة</SelectItem>
                        <SelectItem value="poor">ضعيفة</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </section>

              <section className="rounded-xl border bg-white p-4 shadow-sm">
                <h3 className="mb-4 text-base font-semibold text-secondary">نتائج فحص البول تحت الميكروسكوب</h3>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="redBloodCells">كرات الدم الحمراء</Label>
                    <Select value={formData.redBloodCells} onValueChange={(v) => updateFormData("redBloodCells", v)}>
                      <SelectTrigger><SelectValue placeholder="اختار الإجابة" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="normal">طبيعي</SelectItem>
                        <SelectItem value="abnormal">غير طبيعي</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="pusCell">خلايا الصديد</Label>
                    <Select value={formData.pusCell} onValueChange={(v) => updateFormData("pusCell", v)}>
                      <SelectTrigger><SelectValue placeholder="اختار الإجابة" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="normal">طبيعي</SelectItem>
                        <SelectItem value="abnormal">غير طبيعي</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="pusCellClumps">تجمعات خلايا الصديد</Label>
                    <Select value={formData.pusCellClumps} onValueChange={(v) => updateFormData("pusCellClumps", v)}>
                      <SelectTrigger><SelectValue placeholder="اختار الإجابة" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="notpresent">غير موجودة</SelectItem>
                        <SelectItem value="present">موجودة</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="bacteria">البكتيريا</Label>
                    <Select value={formData.bacteria} onValueChange={(v) => updateFormData("bacteria", v)}>
                      <SelectTrigger><SelectValue placeholder="اختار الإجابة" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="notpresent">غير موجودة</SelectItem>
                        <SelectItem value="present">موجودة</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <div className="border-t pt-6">
            <Button
              onClick={handleCalculate}
              disabled={
                isCalculating ||
                !formData.hypertension ||
                !formData.diabetes ||
                !formData.anemia ||
                !formData.pedalEdema
              }
              className="w-full bg-primary text-white hover:bg-primary/90"
              size="lg"
            >
              {isCalculating ? "جاري حساب مستوى الخطر..." : "احسب خطر الإصابة بأمراض الكلى"}
            </Button>

            {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
          </div>
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {getRiskIcon(result.riskLevel)}
              نتائج تقييم مستوى الخطر
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="text-center space-y-4">
              <div className={`text-3xl font-bold ${getRiskColor(result.riskLevel)}`}>
                {result.riskLevel === "Low" ? "مستوى خطر منخفض" : result.riskLevel === "Moderate" ? "مستوى خطر متوسط" : "مستوى خطر مرتفع"}
              </div>
              <div className="text-lg text-gray-600">نسبة الخطر: {result.riskPercentage}%</div>
              <Progress value={result.riskPercentage} className="w-full h-3" />
            </div>

            {result.riskFactors.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-lg font-semibold text-secondary">عوامل الخطر اللي تم تحديدها:</h4>
                <ul className="space-y-2">
                  {result.riskFactors.map((factor, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-yellow-500 mt-0.5 flex-shrink-0" />
                      <span className="text-gray-700">{factor}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.recommendations.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-lg font-semibold text-secondary">التوصيات:</h4>
                <ul className="space-y-2">
                  {result.recommendations.map((rec, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
                      <span className="text-gray-700">{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-5 w-5 text-yellow-600 mt-0.5 flex-shrink-0" />
                <div className="text-sm text-yellow-800">
                  <strong>إخلاء المسؤولية الطبية:</strong> التقييم ده مخصص لتقديم المعلومات والتوعية فقط، ومش بديل عن استشارة الطبيب المتخصص. من فضلك استشر مقدم رعاية صحية أو طبيب متخصص في أمراض الكلى للحصول على التشخيص والعلاج المناسب.
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

async function safeText(res: Response) {
  try {
    return await res.text();
  } catch {
    return "";
  }
}