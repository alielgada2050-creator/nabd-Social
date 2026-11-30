# نبض — المعمارية الهندسية

منصة عربية مجانية لتحليل حسابات التواصل، ورصد الترند والفيرال، وإدارة الحملات. موقع ثابت على GitHub Pages بدون خادم.

```mermaid
flowchart LR
  subgraph UI[الواجهة]
    UI-LOGIN[تسجيل الدخول]
    UI-SUMMARY[ملخص العلامة]
    UI-ACCOUNTS[حساباتي]
    UI-TRENDS[رادار الترند]
    UI-CAMPAIGNS[الحملات]
    UI-COMPETITORS[المنافسون]
    UI-REPORTS[التقارير]
  end
  subgraph LOGIC[المنطق]
    MOD-AUTH[المصادقة]
    MOD-ROUTER[الموجّه]
    MOD-VIRAL[كاشف الفيرال]
    MOD-STORE[التخزين المحلي]
    MOD-YT[مزامنة يوتيوب]
  end
  subgraph DATA[البيانات]
    DATA-ACCOUNT[الحساب]
    DATA-POST[المنشور]
    DATA-CAMPAIGN[الحملة]
    DATA-COMPETITOR[المنافس]
  end
  subgraph EXT[خدمات خارجية]
    EXT-GIS[Google Identity Services]
    EXT-YTAPI[YouTube Data API v3]
  end
  UI-LOGIN --> MOD-AUTH --> EXT-GIS
  UI-ACCOUNTS --> MOD-YT --> EXT-YTAPI
  UI-TRENDS --> MOD-VIRAL --> DATA-POST
  UI-TRENDS --> MOD-YT
  UI-SUMMARY --> MOD-VIRAL
  UI-CAMPAIGNS --> MOD-STORE --> DATA-CAMPAIGN
  UI-COMPETITORS --> MOD-YT
  UI-COMPETITORS --> MOD-STORE --> DATA-COMPETITOR
  MOD-STORE --> DATA-ACCOUNT
  MOD-STORE --> DATA-POST
```

## القرارات (ADR)
- **ADR-001 موقع ثابت بدون خادم**: مجاني على GitHub Pages. البديل المرفوض: خادم Node (يحتاج استضافة مدفوعة).
- **ADR-002 الدخول بجوجل عبر GIS**: زر «Sign in with Google» يعطي الاسم والصورة والإيميل. التوكن يبقى في الذاكرة فقط ولا يُحفظ.
- **ADR-003 يوتيوب عبر OAuth بصلاحية قراءة فقط** (`youtube.readonly`): قناة المستخدم، الأكثر رواجًا في السعودية، وقنوات المنافسين.
- **ADR-004 تيك توك وفيسبوك ولينكدإن**: لا توجد واجهات مجانية للقراءة من المتصفح؛ تُستورد لقطات (Snapshot) أو تُدخل يدويًا، والربط الرسمي مرحلة لاحقة تحتاج خادمًا.
- **ADR-005 التخزين**: `localStorage` لكل مستخدم (مفتاح بالإيميل). البديل اللاحق: Firebase/Supabase عند فتح الحسابات للعامة.
- **ADR-006 كاشف الفيرال نسبي**: مشاهدات المنشور ÷ وسيط الحساب. ترند ≥ 2×، سوبر ترند ≥ 5×، فيرال ≥ 10×.

## خطة التنفيذ
1. البيانات والتخزين ← 2. كاشف الفيرال ← 3. المصادقة ← 4. مزامنة يوتيوب ← 5. الشاشات ← 6. النشر عبر GitHub Actions.

## أماكن الأجزاء
ابحث عن المعرّف بين قوسين في الكود، مثلًا: `grep -rn "\[MOD-VIRAL\]" assets/`.
