// Тексты политики конфиденциальности и страницы удаления аккаунта.
// Писать только то, что игра и сервер делают на самом деле.
const MAIL = 'levelupperai@gmail.com';

// p: название, [заголовок, абзац...] ... ; d: страница удаления
const TEXT = {
  ru: { name: 'Русский', p: ['Политика конфиденциальности',
    ['Что мы храним', 'ID и короткий ID игрока, ник, язык, дату регистрации, последний вход, версию игры, монеты, прогресс и прокачку, номер генератора уровней, бан, отметку о подозрительных результатах, историю монет и забегов, предметы и подарки. Ещё храним тип устройства: iOS, Android или ПК; модель и User-Agent не сохраняем. Почту, имя и телефон наши таблицы не хранят.'],
    ['Зачем', 'Чтобы сохранять монеты и прогресс, не давать их накручивать и блокировать нарушителей.'],
    ['Где', 'На сервере Supabase в Германии (Франкфурт). Система входа Supabase сама ведёт технические журналы, в них есть IP-адрес. Сама игра загружается с GitHub Pages, где GitHub тоже видит IP-адрес.'],
    ['Чего мы не делаем', 'Не продаём данные и не показываем рекламу.'],
    ['Срок хранения', 'Пока вы не удалите аккаунт. Подробные записи о забегах старше 30 дней удаляются или складываются в одну при вашем следующем входе. Если владелец игры менял ваш аккаунт, в его журнале действий остаётся ваш ID, без ника, и после удаления.'],
    ['На вашем устройстве', 'В памяти браузера лежат ключ входа, настройки, прогресс и ещё не отправленные забеги.'],
    ['Аккаунт привязан к устройству', 'Он держится на ключе в памяти браузера. Если стереть данные сайта или сменить телефон, вернуть аккаунт не получится.'],
    ['Как удалить', 'В игре: кнопка профиля на главном экране, затем «Удалить аккаунт».'],
    ['Связь', 'Напишите на levelupperai@gmail.com и укажите короткий ID из профиля. Письмо и ваш адрес увидит владелец игры, они используются только для ответа.']],
    d: ['Удаление аккаунта', 'Откройте игру, нажмите кнопку профиля на главном экране, затем «Удалить аккаунт» и подтвердите. Нужен интернет. Ник, монеты и прогресс удаляются сразу и навсегда.', 'Если открыть игру нельзя, напишите на levelupperai@gmail.com и укажите короткий ID из профиля. Письмо и ваш адрес увидит владелец игры и использует только для ответа. Аккаунт он удалит вручную.'], s: 'удаление аккаунта', link: 'Политика конфиденциальности', del: 'Удаление аккаунта' },
  uk: { name: 'Українська', p: ['Політика конфіденційності',
    ['Що ми зберігаємо', 'ID та короткий ID гравця, нік, мову, дату реєстрації, останній вхід, версію гри, монети, прогрес і прокачування, номер генератора рівнів, бан, позначку про підозрілі результати, історію монет і забігів, предмети та подарунки. Ще зберігаємо тип пристрою: iOS, Android або ПК; модель і User-Agent не зберігаємо. Пошту, ім’я та телефон наші таблиці не зберігають.'],
    ['Навіщо', 'Щоб зберігати монети та прогрес, не давати їх накручувати й блокувати порушників.'],
    ['Де', 'На сервері Supabase в Німеччині (Франкфурт). Система входу Supabase сама веде технічні журнали, у них є IP-адреса. Сама гра завантажується з GitHub Pages, де GitHub також бачить IP-адресу.'],
    ['Чого ми не робимо', 'Не продаємо дані й не показуємо рекламу.'],
    ['Строк зберігання', 'Доки ви не видалите акаунт. Докладні записи про забіги, старші за 30 днів, видаляються або складаються в один під час вашого наступного входу. Якщо власник гри змінював ваш акаунт, у його журналі дій залишається ваш ID, без ніка, і після видалення.'],
    ['На вашому пристрої', 'У пам’яті браузера лежать ключ входу, налаштування, прогрес і ще не надіслані забіги.'],
    ['Акаунт прив’язаний до пристрою', 'Він тримається на ключі в пам’яті браузера. Якщо стерти дані сайту або змінити телефон, повернути акаунт не вийде.'],
    ['Як видалити', 'У грі: кнопка профілю на головному екрані, потім «Видалити акаунт».'],
    ['Зв’язок', 'Напишіть на levelupperai@gmail.com і вкажіть короткий ID з профілю. Лист і вашу адресу побачить власник гри, вони використовуються лише для відповіді.']],
    d: ['Видалення акаунта', 'Відкрийте гру, натисніть кнопку профілю на головному екрані, потім «Видалити акаунт» і підтвердьте. Потрібен інтернет. Нік, монети та прогрес видаляються одразу й назавжди.', 'Якщо відкрити гру не можна, напишіть на levelupperai@gmail.com і вкажіть короткий ID з профілю. Лист і вашу адресу побачить власник гри та використає лише для відповіді. Акаунт він видалить вручну.'], s: 'видалення акаунта', link: 'Політика конфіденційності', del: 'Видалення акаунта' },
  en: { name: 'English', p: ['Privacy Policy',
    ['What we store', 'Player ID and short ID, nickname, language, registration date, last sign-in, game version, coins, progress and upgrades, level generator number, ban status, a mark for suspicious results, history of coins and runs, items and gifts. We also store the device type: iOS, Android or PC; we do not save the model or User-Agent. Our tables do not store email, real name or phone number.'],
    ['Why', 'To keep your coins and progress, to stop cheating and to block rule breakers.'],
    ['Where', 'On a Supabase server in Germany (Frankfurt). The Supabase sign-in system keeps its own technical logs, which include IP addresses. The game itself is loaded from GitHub Pages, where GitHub also sees your IP address.'],
    ['What we do not do', 'We do not sell data and we do not show ads.'],
    ['How long', 'Until you delete the account. Detailed run records older than 30 days are deleted or merged into one the next time you play. If the game’s owner changed your account, their action log keeps your ID, without the nickname, even after deletion.'],
    ['On your device', 'The browser storage holds your sign-in key, settings, progress and runs not yet sent.'],
    ['The account is tied to the device', 'It depends on a key in the browser storage. If you clear the site data or switch phones, the account cannot be recovered.'],
    ['How to delete', 'In the game: the profile button on the main screen, then “Delete account”.'],
    ['Contact', 'Write to levelupperai@gmail.com and give the short ID from your profile. The game’s owner sees your message and address and uses them only to reply.']],
    d: ['Deleting your account', 'Open the game, tap the profile button on the main screen, then “Delete account” and confirm. Internet is required. Your nickname, coins and progress are deleted at once and for good.', 'If you cannot open the game, write to levelupperai@gmail.com and give the short ID from your profile. The game’s owner sees your message and address and uses them only to reply. The account will be deleted by hand.'], s: 'delete account', link: 'Privacy Policy', del: 'Deleting your account' },
  de: { name: 'Deutsch', p: ['Datenschutzerklärung',
    ['Was wir speichern', 'Spieler-ID und Kurz-ID, Name im Spiel, Sprache, Datum der Registrierung, letzte Anmeldung, Spielversion, Münzen, Fortschritt und Verbesserungen, Nummer des Levelgenerators, Sperre, Vermerk über verdächtige Ergebnisse, Verlauf der Münzen und Läufe, Gegenstände und Geschenke. Außerdem speichern wir den Gerätetyp: iOS, Android oder PC; Modell und User-Agent speichern wir nicht. Unsere Tabellen speichern keine E-Mail, keinen echten Namen und keine Telefonnummer.'],
    ['Wozu', 'Um Münzen und Fortschritt zu sichern, Schummeln zu verhindern und Regelbrecher zu sperren.'],
    ['Wo', 'Auf einem Supabase-Server in Deutschland (Frankfurt). Das Anmeldesystem von Supabase führt eigene technische Protokolle, die IP-Adressen enthalten. Das Spiel selbst wird von GitHub Pages geladen, wo GitHub ebenfalls die IP-Adresse sieht.'],
    ['Was wir nicht tun', 'Wir verkaufen keine Daten und zeigen keine Werbung.'],
    ['Wie lange', 'Bis du das Konto löschst. Ausführliche Einträge zu Läufen, die älter als 30 Tage sind, werden bei deiner nächsten Anmeldung gelöscht oder zu einem zusammengefasst. Hat der Betreiber dein Konto geändert, bleibt deine ID ohne Namen auch nach dem Löschen in seinem Aktionsprotokoll.'],
    ['Auf deinem Gerät', 'Im Browserspeicher liegen der Anmeldeschlüssel, Einstellungen, Fortschritt und noch nicht gesendete Läufe.'],
    ['Das Konto ist an das Gerät gebunden', 'Es hängt an einem Schlüssel im Browserspeicher. Wenn du die Websitedaten löschst oder das Telefon wechselst, lässt sich das Konto nicht wiederherstellen.'],
    ['So löschst du es', 'Im Spiel: Profil-Knopf auf dem Startbildschirm, dann „Konto löschen“.'],
    ['Kontakt', 'Schreib an levelupperai@gmail.com und nenne die Kurz-ID aus deinem Profil. Der Betreiber des Spiels sieht deine Nachricht und Adresse und nutzt sie nur, um zu antworten.']],
    d: ['Konto löschen', 'Öffne das Spiel, tippe auf dem Startbildschirm auf den Profil-Knopf, dann auf „Konto löschen“ und bestätige. Dafür ist Internet nötig. Name, Münzen und Fortschritt werden sofort und endgültig gelöscht.', 'Wenn du das Spiel nicht öffnen kannst, schreib an levelupperai@gmail.com und nenne die Kurz-ID aus deinem Profil. Der Betreiber sieht deine Nachricht und Adresse und nutzt sie nur, um zu antworten. Er löscht das Konto von Hand.'], s: 'Konto löschen', link: 'Datenschutzerklärung', del: 'Konto löschen' },
  es: { name: 'Español', p: ['Política de privacidad',
    ['Qué guardamos', 'ID e ID corto del jugador, apodo, idioma, fecha de registro, último acceso, versión del juego, monedas, progreso y mejoras, número del generador de niveles, bloqueo, marca de resultados sospechosos, historial de monedas y partidas, objetos y regalos. También guardamos el tipo de dispositivo: iOS, Android o PC; no guardamos el modelo ni el User-Agent. Nuestras tablas no guardan correo, nombre real ni teléfono.'],
    ['Para qué', 'Para conservar tus monedas y progreso, evitar trampas y bloquear a quien incumpla las reglas.'],
    ['Dónde', 'En un servidor de Supabase en Alemania (Fráncfort). El sistema de acceso de Supabase mantiene sus propios registros técnicos, que incluyen la dirección IP. El juego se descarga de GitHub Pages, donde GitHub también ve tu dirección IP.'],
    ['Lo que no hacemos', 'No vendemos datos ni mostramos anuncios.'],
    ['Durante cuánto tiempo', 'Hasta que borres la cuenta. Los registros detallados de partidas de más de 30 días se borran o se juntan en uno la próxima vez que entres. Si el dueño del juego cambió tu cuenta, su registro de acciones conserva tu ID, sin el apodo, incluso después del borrado.'],
    ['En tu dispositivo', 'El almacenamiento del navegador guarda la clave de acceso, los ajustes, el progreso y las partidas aún no enviadas.'],
    ['La cuenta está ligada al dispositivo', 'Depende de una clave guardada en el navegador. Si borras los datos del sitio o cambias de teléfono, la cuenta no se puede recuperar.'],
    ['Cómo borrarla', 'En el juego: botón de perfil en la pantalla principal y luego «Borrar cuenta».'],
    ['Contacto', 'Escribe a levelupperai@gmail.com e indica el ID corto de tu perfil. El dueño del juego ve tu mensaje y tu dirección y los usa solo para responderte.']],
    d: ['Borrar la cuenta', 'Abre el juego, toca el botón de perfil en la pantalla principal, luego «Borrar cuenta» y confirma. Hace falta internet. El apodo, las monedas y el progreso se borran al instante y para siempre.', 'Si no puedes abrir el juego, escribe a levelupperai@gmail.com e indica el ID corto de tu perfil. El dueño del juego ve tu mensaje y tu dirección y los usa solo para responderte. Borrará la cuenta a mano.'], s: 'borrar la cuenta', link: 'Política de privacidad', del: 'Borrar la cuenta' },
  fr: { name: 'Français', p: ['Politique de confidentialité',
    ['Ce que nous conservons', 'ID et ID court du joueur, pseudo, langue, date d’inscription, dernière connexion, version du jeu, pièces, progression et améliorations, numéro du générateur de niveaux, blocage, marque de résultats suspects, historique des pièces et des parties, objets et cadeaux. Nous conservons aussi le type d’appareil : iOS, Android ou PC ; ni le modèle ni le User-Agent ne sont enregistrés. Nos tables ne contiennent ni e-mail, ni vrai nom, ni téléphone.'],
    ['Pourquoi', 'Pour garder tes pièces et ta progression, empêcher la triche et bloquer les contrevenants.'],
    ['Où', 'Sur un serveur Supabase en Allemagne (Francfort). Le système de connexion de Supabase tient ses propres journaux techniques, qui contiennent l’adresse IP. Le jeu est chargé depuis GitHub Pages, où GitHub voit aussi ton adresse IP.'],
    ['Ce que nous ne faisons pas', 'Nous ne vendons pas de données et n’affichons pas de publicité.'],
    ['Combien de temps', 'Jusqu’à la suppression du compte. Les enregistrements détaillés de parties de plus de 30 jours sont supprimés ou fusionnés à ta prochaine connexion. Si le propriétaire du jeu a modifié ton compte, son journal d’actions garde ton ID, sans le pseudo, même après la suppression.'],
    ['Sur ton appareil', 'Le stockage du navigateur contient la clé de connexion, les réglages, la progression et les parties pas encore envoyées.'],
    ['Le compte est lié à l’appareil', 'Il dépend d’une clé gardée dans le navigateur. Si tu effaces les données du site ou changes de téléphone, le compte est irrécupérable.'],
    ['Comment le supprimer', 'Dans le jeu\u00a0: bouton profil sur l’écran principal, puis «\u00a0Supprimer\u00a0».'],
    ['Contact', 'Écris à levelupperai@gmail.com et indique l’ID court de ton profil. Le propriétaire du jeu voit ton message et ton adresse et ne s’en sert que pour te répondre.']],
    d: ['Suppression du compte', 'Ouvre le jeu, touche le bouton profil sur l’écran principal, puis «\u00a0Supprimer\u00a0» et confirme. Internet est nécessaire. Le pseudo, les pièces et la progression sont supprimés aussitôt et définitivement.', 'Si tu ne peux pas ouvrir le jeu, écris à levelupperai@gmail.com et indique l’ID court de ton profil. Le propriétaire du jeu voit ton message et ton adresse et ne s’en sert que pour te répondre. Il supprimera le compte à la main.'], s: 'suppression du compte', link: 'Politique de confidentialité', del: 'Suppression du compte' },
  it: { name: 'Italiano', p: ['Informativa sulla privacy',
    ['Cosa conserviamo', 'ID e ID breve del giocatore, nickname, lingua, data di registrazione, ultimo accesso, versione del gioco, monete, progressi e potenziamenti, numero del generatore di livelli, blocco, segnalazione di risultati sospetti, cronologia di monete e partite, oggetti e regali. Conserviamo anche il tipo di dispositivo: iOS, Android o PC; non salviamo il modello né lo User-Agent. Le nostre tabelle non conservano e-mail, nome reale né telefono.'],
    ['Perché', 'Per conservare monete e progressi, impedire i trucchi e bloccare chi viola le regole.'],
    ['Dove', 'Su un server Supabase in Germania (Francoforte). Il sistema di accesso di Supabase tiene propri registri tecnici, che includono l’indirizzo IP. Il gioco viene caricato da GitHub Pages, dove anche GitHub vede il tuo indirizzo IP.'],
    ['Cosa non facciamo', 'Non vendiamo dati e non mostriamo pubblicità.'],
    ['Per quanto tempo', 'Finché non elimini l’account. Le registrazioni dettagliate delle partite più vecchie di 30 giorni vengono eliminate o unite in una al tuo accesso successivo. Se il proprietario del gioco ha modificato il tuo account, il suo registro delle azioni conserva il tuo ID, senza nickname, anche dopo l’eliminazione.'],
    ['Sul tuo dispositivo', 'La memoria del browser contiene la chiave di accesso, le impostazioni, i progressi e le partite non ancora inviate.'],
    ['L’account è legato al dispositivo', 'Dipende da una chiave nella memoria del browser. Se cancelli i dati del sito o cambi telefono, l’account non si può recuperare.'],
    ['Come eliminarlo', 'Nel gioco: pulsante profilo nella schermata principale, poi «Elimina account».'],
    ['Contatti', 'Scrivi a levelupperai@gmail.com indicando l’ID breve del tuo profilo. Il proprietario del gioco vede il messaggio e il tuo indirizzo e li usa solo per risponderti.']],
    d: ['Eliminazione dell’account', 'Apri il gioco, tocca il pulsante profilo nella schermata principale, poi «Elimina account» e conferma. Serve internet. Nickname, monete e progressi vengono eliminati subito e per sempre.', 'Se non riesci ad aprire il gioco, scrivi a levelupperai@gmail.com indicando l’ID breve del tuo profilo. Il proprietario del gioco vede il messaggio e il tuo indirizzo e li usa solo per risponderti. Eliminerà l’account a mano.'], s: 'eliminazione dell’account', link: 'Informativa sulla privacy', del: 'Eliminazione dell’account' },
  pt: { name: 'Português', p: ['Política de privacidade',
    ['O que guardamos', 'ID e ID curto do jogador, apelido, idioma, data de cadastro, último acesso, versão do jogo, moedas, progresso e melhorias, número do gerador de fases, bloqueio, marca de resultados suspeitos, histórico de moedas e partidas, itens e presentes. Também guardamos o tipo de aparelho: iOS, Android ou PC; não salvamos o modelo nem o User-Agent. Nossas tabelas não guardam e-mail, nome real nem telefone.'],
    ['Para quê', 'Para manter suas moedas e progresso, impedir trapaças e bloquear quem quebra as regras.'],
    ['Onde', 'Em um servidor Supabase na Alemanha (Frankfurt). O sistema de login do Supabase mantém registros técnicos próprios, que incluem o endereço IP. O jogo é carregado do GitHub Pages, onde o GitHub também vê seu endereço IP.'],
    ['O que não fazemos', 'Não vendemos dados e não mostramos anúncios.'],
    ['Por quanto tempo', 'Até você excluir a conta. Registros detalhados de partidas com mais de 30 dias são apagados ou juntados em um no seu próximo acesso. Se o dono do jogo alterou sua conta, o registro de ações dele mantém seu ID, sem o apelido, mesmo depois da exclusão.'],
    ['No seu aparelho', 'O armazenamento do navegador guarda a chave de acesso, os ajustes, o progresso e as partidas ainda não enviadas.'],
    ['A conta é ligada ao aparelho', 'Ela depende de uma chave no armazenamento do navegador. Se você limpar os dados do site ou trocar de telefone, não dá para recuperar a conta.'],
    ['Como excluir', 'No jogo: botão de perfil na tela principal, depois “Excluir conta”.'],
    ['Contato', 'Escreva para levelupperai@gmail.com informando o ID curto do seu perfil. O dono do jogo vê sua mensagem e seu endereço e os usa apenas para responder.']],
    d: ['Exclusão da conta', 'Abra o jogo, toque no botão de perfil na tela principal, depois em “Excluir conta” e confirme. É preciso internet. Apelido, moedas e progresso são apagados na hora e para sempre.', 'Se não conseguir abrir o jogo, escreva para levelupperai@gmail.com informando o ID curto do seu perfil. O dono do jogo vê sua mensagem e seu endereço e os usa apenas para responder. Ele excluirá a conta manualmente.'], s: 'excluir a conta', link: 'Política de privacidade', del: 'Exclusão da conta' },
  pl: { name: 'Polski', p: ['Polityka prywatności',
    ['Co przechowujemy', 'ID i krótkie ID gracza, nick, język, datę rejestracji, ostatnie logowanie, wersję gry, monety, postęp i ulepszenia, numer generatora poziomów, blokadę, oznaczenie podejrzanych wyników, historię monet i biegów, przedmioty i prezenty. Przechowujemy też typ urządzenia: iOS, Android lub PC; nie zapisujemy modelu ani User-Agent. Nasze tabele nie przechowują e-maila, imienia i nazwiska ani telefonu.'],
    ['Po co', 'Aby zachować monety i postęp, nie dopuszczać do oszustw i blokować łamiących zasady.'],
    ['Gdzie', 'Na serwerze Supabase w Niemczech (Frankfurt). System logowania Supabase prowadzi własne dzienniki techniczne, które zawierają adres IP. Sama gra jest pobierana z GitHub Pages, gdzie GitHub także widzi adres IP.'],
    ['Czego nie robimy', 'Nie sprzedajemy danych i nie wyświetlamy reklam.'],
    ['Jak długo', 'Dopóki nie usuniesz konta. Szczegółowe wpisy o biegach starsze niż 30 dni są usuwane lub łączone w jeden przy następnym wejściu. Jeśli właściciel gry zmieniał twoje konto, w jego dzienniku działań zostaje twoje ID, bez nicku, także po usunięciu.'],
    ['Na twoim urządzeniu', 'W pamięci przeglądarki są klucz logowania, ustawienia, postęp i jeszcze niewysłane biegi.'],
    ['Konto jest związane z urządzeniem', 'Opiera się na kluczu w pamięci przeglądarki. Po wyczyszczeniu danych strony lub zmianie telefonu konta nie da się odzyskać.'],
    ['Jak usunąć', 'W grze: przycisk profilu na ekranie głównym, potem „Usuń konto”.'],
    ['Kontakt', 'Napisz na levelupperai@gmail.com i podaj krótkie ID z profilu. Właściciel gry widzi wiadomość i twój adres i używa ich tylko do odpowiedzi.']],
    d: ['Usuwanie konta', 'Otwórz grę, naciśnij przycisk profilu na ekranie głównym, potem „Usuń konto” i potwierdź. Potrzebny jest internet. Nick, monety i postęp są usuwane od razu i na zawsze.', 'Jeśli nie możesz otworzyć gry, napisz na levelupperai@gmail.com i podaj krótkie ID z profilu. Właściciel gry widzi wiadomość i twój adres i używa ich tylko do odpowiedzi. Usunie konto ręcznie.'], s: 'usunięcie konta', link: 'Polityka prywatności', del: 'Usuwanie konta' },
  tr: { name: 'Türkçe', p: ['Gizlilik Politikası',
    ['Neleri saklıyoruz', 'Oyuncu ID’si ve kısa ID, takma ad, dil, kayıt tarihi, son giriş, oyun sürümü, altınlar, ilerleme ve geliştirmeler, bölüm üretici numarası, engel durumu, şüpheli sonuç işareti, altın ve koşu geçmişi, eşyalar ve hediyeler. Cihaz türünü de saklarız: iOS, Android veya PC; modeli ve User-Agent bilgisini kaydetmeyiz. Tablolarımız e-posta, gerçek ad veya telefon saklamaz.'],
    ['Neden', 'Altınlarını ve ilerlemeni korumak, hileyi önlemek ve kural çiğneyenleri engellemek için.'],
    ['Nerede', 'Almanya’daki (Frankfurt) bir Supabase sunucusunda. Supabase giriş sistemi, IP adresi içeren kendi teknik kayıtlarını tutar. Oyunun kendisi GitHub Pages’ten yüklenir; GitHub da IP adresini görür.'],
    ['Yapmadıklarımız', 'Verileri satmıyoruz ve reklam göstermiyoruz.'],
    ['Ne kadar süre', 'Hesabı silene kadar. 30 günden eski ayrıntılı koşu kayıtları bir sonraki girişinde silinir veya tek kayıtta birleştirilir. Oyunun sahibi hesabında değişiklik yaptıysa, işlem günlüğünde ID’n takma ad olmadan, silmeden sonra da kalır.'],
    ['Cihazında', 'Tarayıcı deposunda giriş anahtarı, ayarlar, ilerleme ve henüz gönderilmemiş koşular bulunur.'],
    ['Hesap cihaza bağlıdır', 'Tarayıcı deposundaki bir anahtara dayanır. Site verilerini silersen veya telefon değiştirirsen hesap geri getirilemez.'],
    ['Nasıl silinir', 'Oyunda: ana ekrandaki profil düğmesi, ardından “Hesabı sil”.'],
    ['İletişim', 'levelupperai@gmail.com adresine yaz ve profilindeki kısa ID’ni belirt. Oyunun sahibi mesajını ve adresini görür ve yalnızca yanıt vermek için kullanır.']],
    d: ['Hesap silme', 'Oyunu aç, ana ekrandaki profil düğmesine, ardından “Hesabı sil”e dokun ve onayla. İnternet gerekir. Takma ad, altınlar ve ilerleme hemen ve kalıcı olarak silinir.', 'Oyunu açamıyorsan levelupperai@gmail.com adresine yaz ve profilindeki kısa ID’ni belirt. Oyunun sahibi mesajını ve adresini görür ve yalnızca yanıt vermek için kullanır. Hesabı elle siler.'], s: 'hesap silme', link: 'Gizlilik Politikası', del: 'Hesap silme' },
};

const page = document.body.dataset.page;
const select = document.getElementById('page-lang');

function pick() {
  let saved = '';
  try { saved = JSON.parse(localStorage.getItem('levelupper.save.v1')).lang; } catch { /* нет сохранения */ }
  const list = [new URLSearchParams(location.search).get('lang'), saved, ...(navigator.languages || [navigator.language])];
  return list.map((c) => String(c || '').toLowerCase().split(/[-_]/)[0]).find((c) => TEXT[c]) || 'en';
}

function add(parent, tag, text) {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  parent.appendChild(e);
  return e;
}
function link(parent, href, text = href) {
  add(add(parent, 'p'), 'a', text).href = href;
}

function render(code) {
  const x = TEXT[code], root = document.getElementById('page');
  root.textContent = '';
  document.documentElement.lang = code;
  if (page === 'privacy') {
    const [title, ...sections] = x.p;
    add(root, 'h1', title);
    for (const [head, body] of sections) { add(root, 'h2', head); add(root, 'p', body); }
    link(root, `mailto:${MAIL}?subject=LEVEL%20UPPER`, MAIL);
    link(root, `./delete.html?lang=${code}`, x.del);
  } else {
    const [title, ...paragraphs] = x.d;
    add(root, 'h1', title);
    for (const p of paragraphs) add(root, 'p', p);
    link(root, `mailto:${MAIL}?subject=${encodeURIComponent(`LEVEL UPPER: ${x.s}, ID `)}`, MAIL);
    link(root, `./privacy.html?lang=${code}`, x.link);
  }
  document.title = 'LEVEL UPPER - ' + root.querySelector('h1').textContent;
}

for (const code in TEXT) add(select, 'option', TEXT[code].name).value = code;
select.value = pick();
select.addEventListener('change', () => render(select.value));
render(select.value);
