# Настройки веб-сервера Timeweb

Основной сайт med-local.ru обслуживается приложением HTML/CSS/JS в App Platform. Правила панели применяются отдельно от deploy/Caddyfile, который используется в варианте Docker.

В настройках приложения med-local в разделе «Настройки веб-сервера» сохранены следующие постоянные перенаправления.

| Исходный адрес | Целевой адрес | Код |
| --- | --- | --- |
| /blog/multipleksny-proryv | /blog/pcr-panely-pp1875-vtoroy-lishniy/ | 301 |
| /blog/multipleksny-proryv/ | /blog/pcr-panely-pp1875-vtoroy-lishniy/ | 308 |
| /blog/gemokonteynery | /blog/gemokonteynery-pp719/ | 308 |
| /blog/gemokonteynery/ | /blog/gemokonteynery-pp719/ | 308 |
| /index.html | / | 308 |

Также настроено перенаправление www.med-local.ru на med-local.ru с кодом 301.

Заголовки устанавливаются правилами set.

| Имя | Значение |
| --- | --- |
| X-Content-Type-Options | nosniff |
| Referrer-Policy | strict-origin-when-cross-origin |
| Strict-Transport-Security | max-age=31536000 |

HSTS включён без распространения на поддомены. Панель допускает до 10 перенаправлений на приложение. Общие правила для всех адресов вида /раздел/index.html предусмотрены в Caddyfile для варианта Docker. При использовании статического приложения проверяйте доступность каждого добавленного адреса и не создавайте перенаправления для файлов, которые должны отдаваться напрямую, например порций блога.

После изменения настроек запустите предложенный панелью деплой. Проверьте коды ответов и заголовки на основном домене после его завершения.
