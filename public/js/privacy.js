
        function googleTranslateElementInit() {
            new google.translate.TranslateElement({
                pageLanguage: 'es',
                autoDisplay: false
            }, 'google_translate_element');
        }

        function syncDropdownWithCookie() {
            var match = document.cookie.match(/(?:^|;) *googtrans=([^;]*)/);
            if (match && match[1]) {
                var lang = match[1].split('/').pop();
                var selector = document.getElementById('languageSelector');
                if (selector && lang) {
                    selector.value = lang;
                }
            }
        }

        function changeLanguage(langCode) {
            var domain = window.location.hostname;
            document.cookie = "googtrans=/es/" + langCode + "; path=/;";
            if (domain) {
                document.cookie = "googtrans=/es/" + langCode + "; path=/; domain=" + domain + ";";
            }

            var selectElem = document.querySelector('.goog-te-combo');
            if (selectElem) {
                selectElem.value = langCode;
                selectElem.dispatchEvent(new Event('change'));
            } else {
                window.location.reload();
            }
        }

        (function() {
            var gt = document.createElement('script');
            gt.type = 'text/javascript';
            gt.async = true;
            gt.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
            document.body.appendChild(gt);
            
            window.addEventListener('DOMContentLoaded', syncDropdownWithCookie);
        })();
    