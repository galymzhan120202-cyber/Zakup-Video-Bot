# Zakup Video Bot

Zakup дизайнындағы дыбысталған видеоны автоматты жасау. Үш контент бағыты: сатып алушылар, құрылыс дүкендері және материал жеткізу кеңестері. Қазақша және орысша сценарийлер, қысқа hook-тер, нақты жауап, кадр жоспары, мұқаба және әрекетке шақыру.

[Жаңа автоматты жасалған дүкен ролигі](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/releases/tag/auto-5f99f7266d265d83cf2e) — 28,43 секунд, 1080×1920, қазақша дауыс, субтитр және түзетілген қазақ қарпі.

## Әлеуметтік профильдерге дайын жинақ

[Логотип, сипаттамалар және барлық сілтемелер](profile-kit/README.md) · [Агентке арналған JSON](profile-kit/manifest.json) · [ZIP жүктеу](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/releases/download/profile-kit-46864851949/zakup-profile-kit.zip)

Instagram, TikTok және YouTube үшін қазақша/орысша био, түпнұсқа логотип, сайт пен мобильді қосымшалар, каталог, тіркелу және серіктес бағыттары дайын. Жинақ профильдерді өзі өзгертпейді; [енгізу тапсырмасы](profile-kit/APPLY-INSTRUCTIONS.md) бар.

## Дайын қор

[Толық ZIP жинағы](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/releases/download/content-library-46723630863/zakup-content-library.zip) · [Қосу стратегиясы](docs/ACQUISITION.md) · [Санақ](content/library/COUNTS.json)

| Бағыт | Екі тілдегі сценарий |
|---|---:|
| Сатып алушылар: 211 тауар, 29 санат, 4 сервис тақырыбы | 488 |
| Дүкендерді қосу: 6 тақырып | 12 |
| Жүргізушілерді қосу: 6 тақырып | 12 |
| **Барлығы** | **512** |

Әр сценарийде **12 hook**. 45 тақырыпқа 540 қазақша/орысша hook жұбы жазылған: 1080 тілдік жазба, оның **1077-сі бірегей ашылу мәтіні**. Тауар контекстеріне қайта қолдануды қосқанда **6144 hook нұсқасы** болады. Бұл сандар дайын MP4 саны емес; барлық өлшеу нәтижелері әзірге бос.

Жинақта 512 өңделетін SVG мұқаба, 204 нақты тауар фотосы және 1536 платформалық сипаттама бар. Фотосы жоқ 29 тауарға Zakup стиліндегі мәтіндік карточка берілген. Брендтің алтын логотипі, Manrope қарпі, қара #0B0F0E және жасыл #00C896 қолданылады.

## Клиент тартуға арналған құрылым

- **Сатып алушы:** таңдау немесе салыстыру мәселесі → нақты материал кеңесі → Zakup-қа тіркелу және каталог.
- **Дүкен:** тауарды каталогта көрсету, баға/қалдық, тапсырыс немесе анкета → дүкенді қосу өтінімі.
- **Жеткізу:** жүкті жоспарлау, көлік таңдау, қабылдау және шығындарды салыстыру → сайт пен қосымшадағы материалдар. Жүргізуші болып тіркелу шақыруы қолданылмайды.

Hook-тің уәдесіне жауап беретін көрініс әр нұсқада көрсетілген. Ұзақ тауар атауы кіріспе сөйлемнен алынып, қосымша жолға қойылады. Диктор мәтінінде Zakup атауының айтылуы «Закуп» түрінде дайындалған.

Әр сипаттамада [Zakup сайты](https://prozakup.com.kz/), [App Store](https://apps.apple.com/kz/app/zakup-kz/id6771825532), [Google Play](https://play.google.com/store/apps/details?id=kz.zakup.app) және аудиторияға арналған әрекет сілтемесі бар. UTM белгілері hook, аудитория және платформаны ажыратады; сайтқа аналитика орнатылмайды.

## Жинақты пайдалану

`hooks/SHORTLIST.md` — редактор таңдаған бастапқы үш нұсқа. `hooks/ALL-HOOKS.csv` — барлық hook, диктор сөзі, контекст, жауап, кадр реті, CTA және сілтемелер. `hooks/by-audience/` — сатып алушы / дүкен / жеткізу қорлары (`driver` — сақталған ішкі идентификатор). `hooks/MEASUREMENT.csv` — 36 салыстыруға арналған бос жоспар.

`scripts/` — толық сценарийлер; `captions/` — сипаттамалар; `covers/` — 1080×1920 SVG; `assets/` — суреттер, қаріп және логотип. SVG мұқабалар ашылғанда assets қалтасы жанында болуы керек.

Тауар дерегі мен айтылым жариялау алдында тексеріледі. Hook-тер әлі аудиторияда сыналған жоқ. Тіркелу, орнату, сілтеме басу және өтінімдерді нақты дерекпен салыстыру қажет.

## GitHub Actions

- **Prepare expanded content library** — толық материалдар мен hook қорын құрастырады; Gemini API шақырмайды.
- **Review prepared content library** — сілтемелерді, hook жауабын, аудитория бағытын және мұқабаларды тексереді.
- **Check video bot** — бот, hook, кезек және сапа тексерісінің 19 тесті.
- **Automatically make Zakup videos** — кеңейтілген қордан бір дыбысталған Full HD ролик жасайды; күн сайын 09:17 Алматы уақытымен.
- **Verify automated video production** — барлық 6144 нұсқаның мәтіні мен көріністерін тексереді.
- **Make Zakup videos / Prepare narrated audio** — бастапқы [14 сценарийге](content/stories.json) арналған рендер және дыбыстау. Кеңейтілген 512 сценарий Automatically make Zakup videos арқылы жасалады.
- **Release narrated content kit** — бастапқы 14 роликтің дауысы толық болғандағы экспорт.

[Алғашқы дыбысталған цемент ролигі](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/releases/tag/videos-46713984832) сақталған. Бұрын Gemini 429 лимиті кездескен. Жаңа генератор квотаға тап болса, дайын дауысты сақтап, кейін жалғастырады.

Әлеуметтік желі аккаунттары қосылмаған. Жұмыс GitHub runner-де орындалады; production серверіне deploy жоқ.

## Әзірлеу

~~~sh
npm ci
npm test
npm run check
node scripts/build-content-library.mjs
~~~

Деректер: [hook қоры](content/hooks.json), [аудиториялар](content/acquisition/audiences.json), [жаңа тақырыптар](content/acquisition/topics.json), [каталог](content/library/products.json).

[Лицензиялар](NOTICE.md) · [Тексеру нәтижелері](docs/VALIDATION.md)


## Автоматты видео генераторы

Күн сайын 09:17 (Алматы) **Automatically make Zakup videos** бір ролик жасауға кіріседі: 512 сценарийден аудитория/тіл/hook таңдау → Gemini дауыс → 1080×1920 MP4 → субтитр → сапа тексерісі → GitHub Release. API квотасы біткенде кезек пен дыбыс сақталып, келесі іске қосуда жалғасады. Дайын роликтер тек техникалық тексерістен өткен соң сақталады; әлеуметтік желіге автоматты жариялау қосылмаған.

[Қазір іске қосу](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/workflows/auto-produce.yml) · [Толық нұсқаулық](automation/README.md)
# Social publishing

YouTube API + Buffer Instagram Reels/TikTok integration is documented in [SOCIAL_AUTOMATION.md](docs/SOCIAL_AUTOMATION.md). The separate Actions workflow is disabled until Zakup credentials and a private/draft smoke test are verified. Existing video generation remains independent.

## Video quality review

Renderer v4: one main message per scene, larger timed advice text, original product photographs, and a dedicated Instagram end card. See [docs/QUALITY_REVIEW.md](docs/QUALITY_REVIEW.md). Run `quality-review.yml` for a full HD before/after video with existing narration and full-size material/advice/Instagram previews. No new TTS or social publishing is used. Production generation and publishing remain paused until separately resumed.

## Retry and checkpoint review

[429/503 audit and Dara Teacher comparison](docs/RELIABILITY.md). Run `reliability-review.yml` for offline fault-injection tests; no Gemini, Buffer or YouTube calls are made. Production generation and social publishing remain paused.

## Сипаттаманы және жариялау дайындығын тексеру

Сипаттамалар: hook → видеода айтылған нақты кеңестер → Zakup-қа жазылу → профиль нұсқауы → сайт/қосымша/әлеуметтік сілтемелер → хэштегтер. [Нақты API мәтіндері](docs/DESCRIPTION_EXAMPLES.md).

`publication-preflight.yml` аккаунттарды, шифрланған тарихты, Cloudinary рұқсатын және Instagram коллаб баптауын тексереді. Ол видео, пост немесе коллаб шақыруын жасамайды. Күнделікті генерация мен жариялау бөлек өшірулі қалады.
