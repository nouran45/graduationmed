import Link from "next/link"
import { Mail, MapPin } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Logo } from "@/components/logo"

export default function ContactPage() {
  return (
    <div className="flex flex-col min-h-screen">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="bg-primary py-2">
          <div className="container flex justify-between items-center">
            <div className="flex items-center gap-2 text-white text-sm">
              <span>مساعد MediCheck الصحي</span>
            </div>
            <div className="flex items-center gap-4">
              <Link href="/login" className="text-white text-sm hover:underline">
                بوابة المرضى
              </Link>
              <Link href="/about" className="text-white text-sm hover:underline">
                من نحن
              </Link>
              <Link href="/contact" className="text-white text-sm hover:underline">
                اتصل بنا
              </Link>
              <Link href="/register" className="text-white text-sm hover:underline">
                إنشاء حساب
              </Link>
            </div>
          </div>
        </div>
        <div className="container py-4">
          <div className="flex justify-between items-center">
            <Logo />
            <nav className="hidden md:flex items-center gap-8">
              <Link className="text-secondary font-medium hover:text-primary transition-colors" href="/">
                الرئيسية
              </Link>
              <Link className="text-secondary font-medium hover:text-primary transition-colors" href="/symptom-checker">
                فاحص الأعراض
              </Link>
              <Link className="text-secondary font-medium hover:text-primary transition-colors" href="/services">
                الخدمات
              </Link>
              <Link className="text-secondary font-medium hover:text-primary transition-colors" href="/about">
                من نحن
              </Link>
            </nav>
            <div className="flex items-center gap-4">
              <Link href="/login">
                <Button
                  variant="outline"
                  size="sm"
                  className="hidden md:flex border-primary text-primary hover:bg-primary hover:text-white"
                >
                  تسجيل الدخول
                </Button>
              </Link>
              <Link href="/symptom-checker">
                <Button size="sm" className="bg-primary text-white hover:bg-primary/90">
                  ابدأ الآن
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="bg-secondary text-white clip-diagonal">
          <div className="container py-16 md:py-24">
            <div className="max-w-3xl mx-auto text-center">
              <h1 className="text-3xl font-bold tracking-tighter sm:text-5xl mb-6">تواصل معنا</h1>
              <p className="text-lg text-gray-200 mb-8">
                هل لديك أي استفسارات أو ملاحظات؟ نحن هنا لمساعدتك. تواصل مع فريقنا باستخدام النموذج أدناه.
              </p>
            </div>
          </div>
        </section>

        <section className="bg-white py-16">
          <div className="container">
            <div className="grid gap-12 lg:grid-cols-2">
              <Card className="border-0 shadow-md overflow-hidden">
                <CardContent className="p-6">
                  <h2 className="text-2xl font-bold text-secondary mb-6">أرسل لنا رسالة</h2>
                  <form className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="first-name" className="text-secondary">
                          الاسم الأول
                        </Label>
                        <Input
                          id="first-name"
                          placeholder="أدخل اسمك الأول"
                          className="border-gray-300 focus:border-primary focus:ring-primary"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="last-name" className="text-secondary">
                          اسم العائلة
                        </Label>
                        <Input
                          id="last-name"
                          placeholder="أدخل اسم العائلة"
                          className="border-gray-300 focus:border-primary focus:ring-primary"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="email" className="text-secondary">
                        البريد الإلكتروني
                      </Label>
                      <Input
                        id="email"
                        type="email"
                        placeholder="name@example.com"
                        className="border-gray-300 focus:border-primary focus:ring-primary"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="subject" className="text-secondary">
                        الموضوع
                      </Label>
                      <Input
                        id="subject"
                        placeholder="كيف يمكننا مساعدتك؟"
                        className="border-gray-300 focus:border-primary focus:ring-primary"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="message" className="text-secondary">
                        الرسالة
                      </Label>
                      <Textarea
                        id="message"
                        placeholder="يرجى توضيح تفاصيل استفسارك..."
                        rows={5}
                        className="border-gray-300 focus:border-primary focus:ring-primary"
                      />
                    </div>

                    <Button className="w-full bg-primary text-white hover:bg-primary/90">
                      إرسال الرسالة
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <div className="space-y-8">
                <div>
                  <h2 className="text-2xl font-bold text-secondary mb-6">معلومات التواصل</h2>
                  <p className="text-gray-600 mb-8">
                    فريقنا متاح من الاثنين إلى الجمعة، من الساعة 9 صباحًا حتى 5 مساءً بتوقيت الساحل الشرقي للولايات المتحدة. نسعى للرد على جميع الاستفسارات خلال 24 ساعة.
                  </p>
                </div>

                <div className="space-y-6">
                  <div className="flex items-start gap-4">
                    <div className="h-10 w-10 rounded-full bg-accent flex items-center justify-center">
                      <Mail className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-medium text-secondary">البريد الإلكتروني</h3>
                      <p className="text-gray-600">support@medicheck.com</p>
                      <p className="text-gray-600">info@medicheck.com</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="h-10 w-10 rounded-full bg-accent flex items-center justify-center">
                      <MapPin className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-medium text-secondary">العنوان</h3>
                      <p className="text-gray-600">123 شارع هيلث أفينيو</p>
                      <p className="text-gray-600">جناح 456</p>
                      <p className="text-gray-600">بوسطن، ماساتشوستس 02110</p>
                    </div>
                  </div>
                </div>

                <div className="mt-8 rounded-lg overflow-hidden h-64 bg-muted">
                  {/* مساحة مخصصة للخريطة */}
                  <div className="w-full h-full flex items-center justify-center bg-gray-100">
                    <p className="text-gray-500">موقع الخريطة</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-muted py-16">
          <div className="container">
            <div className="text-center mb-12">
              <h2 className="text-3xl font-bold text-secondary mb-4">الأسئلة الشائعة</h2>
              <p className="text-gray-600 max-w-2xl mx-auto">
                اعثر على إجابات للأسئلة الشائعة حول MediCheck
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
              {[
                {
                  question: "هل يُعد MediCheck بديلًا عن الاستشارة الطبية المتخصصة؟",
                  answer:
                    "لا، تم تصميم MediCheck لتقديم المعلومات والإرشادات الصحية، لكنه لا يُغني عن الاستشارة الطبية المتخصصة أو التشخيص أو العلاج. احرص دائمًا على استشارة مقدم رعاية صحية مؤهل عند وجود أي مخاوف تتعلق بصحتك.",
                },
                {
                  question: "ما مدى دقة فاحص الأعراض؟",
                  answer:
                    "يستخدم فاحص الأعراض لدينا خوارزميات متقدمة ومعرفة طبية لتحديد الحالات المحتملة المرتبطة بالأعراض التي تعاني منها. ورغم حرصنا على تحقيق أعلى مستوى من الدقة، يجب تذكر أن العديد من الحالات الصحية قد تتشابه في أعراضها، وأن التشخيص الصحيح يتطلب تقييمًا طبيًا متخصصًا.",
                },
                {
                  question: "هل يتم الحفاظ على خصوصية معلوماتي الصحية؟",
                  answer:
                    "نعم، نولي خصوصيتك أهمية كبيرة. يتم تشفير جميع معلوماتك الصحية وتخزينها بشكل آمن. ولا نشارك معلوماتك الصحية الشخصية مع أي جهات خارجية دون الحصول على موافقتك الصريحة.",
                },
                {
                  question: "كيف يمكنني استرداد أموالي؟",
                  answer:
                    "إذا لم تكن راضيًا عن اشتراكك المدفوع، يمكنك طلب استرداد المبلغ خلال 14 يومًا من تاريخ الشراء. يُرجى التواصل مع فريق الدعم عبر البريد الإلكتروني support@medicheck.com مع توضيح تفاصيل طلب الشراء.",
                },
              ].map((faq, index) => (
                <div key={index} className="bg-white p-6 rounded-lg shadow-sm">
                  <h3 className="text-lg font-bold text-secondary mb-2">{faq.question}</h3>
                  <p className="text-gray-600">{faq.answer}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-secondary text-white">
        <div className="container py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="space-y-4">
              <Logo />
              <p className="text-gray-300 text-sm">
                يقدم MediCheck خدمة فحص الأعراض والتعرّف على الحالات الصحية المحتملة، بسرعة ودقة مع الحفاظ على خصوصيتك.
              </p>
              <div className="flex gap-4">
                <a href="#" className="text-white hover:text-primary">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path>
                  </svg>
                </a>
                <a href="#" className="text-white hover:text-primary">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
                  </svg>
                </a>
                <a href="#" className="text-white hover:text-primary">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M23 3a10.9 10.9 0 0 1-3.14 1.53 4.48 4.48 0 0 0-7.86 3v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 20-11.5a4.5 4.5 0 0 0-.08-.83A7.72 7.72 0 0 0 23 3z"></path>
                  </svg>
                </a>
              </div>
            </div>

            <div>
              <h3 className="font-bold mb-4">الخدمات</h3>
              <ul className="space-y-2">
                <li>
                  <Link href="/symptom-checker" className="text-gray-300 hover:text-white">
                    فاحص الأعراض
                  </Link>
                </li>
                <li>
                  <Link href="/photo-analysis" className="text-gray-300 hover:text-white">
                    تحليل الصور
                  </Link>
                </li>
                <li>
                  <Link href="/health-chat" className="text-gray-300 hover:text-white">
                    المحادثة الصحية
                  </Link>
                </li>
                <li>
                  <Link href="/health-library" className="text-gray-300 hover:text-white">
                    المكتبة الصحية
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-bold mb-4">الشركة</h3>
              <ul className="space-y-2">
                <li>
                  <Link href="/about" className="text-gray-300 hover:text-white">
                    من نحن
                  </Link>
                </li>
                <li>
                  <Link href="/careers" className="text-gray-300 hover:text-white">
                    الوظائف
                  </Link>
                </li>
                <li>
                  <Link href="/blog" className="text-gray-300 hover:text-white">
                    المدونة
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="text-gray-300 hover:text-white">
                    اتصل بنا
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-bold mb-4">القسم القانوني</h3>
              <ul className="space-y-2">
                <li>
                  <Link href="/terms" className="text-gray-300 hover:text-white">
                    شروط الخدمة
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="text-gray-300 hover:text-white">
                    سياسة الخصوصية
                  </Link>
                </li>
                <li>
                  <Link href="/disclaimer" className="text-gray-300 hover:text-white">
                    إخلاء المسؤولية الطبية
                  </Link>
                </li>
                <li>
                  <Link href="/accessibility" className="text-gray-300 hover:text-white">
                    سهولة الوصول
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="border-t border-gray-700 mt-8 pt-8 flex flex-col md:flex-row justify-between items-center">
            <p className="text-sm text-gray-400">© 2025 MediCheck. جميع الحقوق محفوظة.</p>
            <p className="text-xs text-gray-400 mt-4 md:mt-0 max-w-md text-center md:text-right">
              <strong>إخلاء المسؤولية الطبية:</strong> المعلومات التي تقدمها هذه الأداة لا تهدف إلى أن تكون بديلًا عن الاستشارة الطبية المتخصصة أو التشخيص أو العلاج. احرص دائمًا على استشارة طبيبك المختص.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
