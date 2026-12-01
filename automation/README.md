# GitHub Actions-ты іске қосу

Бот пен барлық материалдар сақталған. Қазіргі CLI кілтінің scope-тары: `gist, read:org, repo`; `workflow` жоқ. Сондықтан GitHub `.github/workflows/` жазуын қабылдамады. Файлдар осында дайын тұр.

GitHub веб-интерфейсінде екі файлды өзгертіңіз:

1. [checks.yml редакторы](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/edit/main/automation/checks.yml): файл жолын **.github/workflows/checks.yml** етіп өзгертіп, Commit changes басыңыз.
2. [render.yml редакторы](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/edit/main/automation/render.yml): файл жолын **.github/workflows/render.yml** етіп өзгертіп, Commit changes басыңыз.

Кодты өзгертудің қажеті жоқ. `checks.yml` негізгі branch-ке сақталған соң код пен 8 макет автоматты тексеріледі. Содан кейін Actions → Make Zakup videos арқылы `topic=all`, `voice=none`, `quality=full`, `save_release=true` таңдаңыз.

Бұл тек GitHub runner-де видео жасайды. Серверге қосылмайды; Instagram, TikTok, YouTube не Buffer аккаунттарын қоспайды.

Дикторсыз үлгіде музыка мен субтитр бар. Кейін Gemini Secret қосып, бір тақырыпты `voice=gemini` режимінде дыбыстауға болады.
