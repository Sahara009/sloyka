/*
 * Лицензионный договор (публичная оферта) SLOYKA CLUB — текст юриста (Лицензия.docx, 19.12.2026).
 * Английская версия — перевод для удобства; при расхождениях действует русский текст.
 * Меняется здесь: новая редакция — поменять OFFER_VERSION (она записывается в согласие на автоплатёж).
 */
import type { Lang } from "./i18n";

export const OFFER_VERSION = "2026-12-19";
export const CONSENT_VERSION = "2026-12-19";

type Doc = { title: string; subtitle: string; sections: { h: string; p: string[] }[] };

export const OFFER: Record<Lang, Doc> = {
  "ru": {
    "title": "Лицензионный договор на 3D-модели",
    "subtitle": "Публичная оферта Sloyka Club",
    "sections": [
      {
        "h": "1. Предмет договора и акцепт оферты",
        "p": [
          "1.1. Максимов Сергей Игоревич (Лицензиар) предлагает российским и иностранным гражданам, лицам без гражданства, предпринимателям и юридическим лицам любых стран (Лицензиатам) заключить договор на сайте sloyka-home.ru (Сайт).",
          "1.2. За вознаграждение Лицензиар открывает доступ к каталогу Sloyka Club и предоставляет простую (неисключительную) лицензию. На всех тарифах, включая «VIP», Лицензиар сохраняет право выдавать лицензии другим лицам.",
          "1.3. Модель — трёхмерное произведение в одном или нескольких файлах, в том числе STL или 3MF. Название, идентификатор, изображение, состав и форматы файлов указаны в карточке модели. Изделие — её физический экземпляр, изготовленный на 3D‑принтере.",
          "1.4. Лицензиат указывает электронную почту, страну и тариф. Для продажи изделий указываются торговые площадки. От имени организации действует её представитель.",
          "1.5. Полная оплата выбранного тарифа означает акцепт оферты. Договор заключён с момента оплаты. Платёж подтверждается сообщением платёжного сервиса."
        ]
      },
      {
        "h": "2. Тарифы и объём предоставляемых прав",
        "p": [
          "2.1. Тариф «Личная подписка». В тариф входят 5 моделей в месяц. За отдельную плату можно получить ещё до 5 моделей в том же месяце. Печать разрешена во всех странах, включая Российскую Федерацию, исключительно для собственного некоммерческого использования. Продажа и передача изделий другим лицам запрещены.",
          "2.2. Тариф «Коммерческий». В тариф входят 10 моделей в месяц. За отдельную плату можно получить ещё до 10 моделей в том же месяце. Использовать модели, печатать, рекламировать и продавать изделия разрешено только за пределами Российской Федерации. Печать на территории Российской Федерации запрещена, в том числе для последующего экспорта.",
          "2.3. Тариф «VIP». Лицензиат подаёт заявку с перечнем стран и площадок продаж. Оплата доступна после письменного одобрения Лицензиара. С момента оплаты Лицензиат получает статус партнёра на срок лицензии и доступ ко всему каталогу без лимита и доплаты за отдельные модели. Печать, реклама и продажа изделий разрешены только в согласованных странах. Использование в Российской Федерации допускается лишь при её прямом указании в одобрении.",
          "2.4. Медиа, опубликованные Лицензиаром в открытом доступе в социальных сетях, а также фотографии из карточек моделей на Сайте доступны для использования только на тарифе «VIP» на условиях раздела 6. Остальные тарифы допускают только просмотр этих материалов.",
          "2.5. Передача, перепродажа и изменение файлов моделей запрещены на всех тарифах. Печать, продажа изделий и использование медиаматериалов допускаются только в пределах тарифа и срока лицензии."
        ]
      },
      {
        "h": "3. Вознаграждение и срок подписки",
        "p": [
          "3.1. Лицензионное вознаграждение за месяц равно цене выбранного тарифа в оплаченном заказе. Оно включает доступ к каталогу и все права по тарифу. Цена дополнительной модели указывается в отдельном заказе. Процент с продаж изделий не взимается.",
          "3.2. В договор входят условия оплаченного заказа, принятая редакция оферты, карточки моделей и одобренная заявка партнёра, если она подавалась. Чек направляется в установленном законом порядке.",
          "3.3. Первый месяц начинается с оплаты и заканчивается в то же время соответствующего числа следующего месяца. Если такого числа нет, применяется последний день этого месяца. При продлении расчёт ведётся от исходного числа оплаты. Границы периода указаны в личном кабинете по московскому времени.",
          "3.4. При успешном списании по разделу 7 подписка продлевается на месяц без перерыва. Лимит обновляется в начале каждого оплаченного месяца. После перерыва срок исчисляется с новой оплаты.",
          "3.5. Права на конкретную модель возникают по пункту 5.2 и прекращаются вместе с подпиской. Это правило распространяется и на дополнительные модели.",
          "3.6. Вознаграждение взимается за возможность получать и использовать модели. Если Лицензиар обеспечил доступ, плата за месяц не пересчитывается, даже если Лицензиат не запросил ни одной ссылки или использовал лимит частично. Иное может быть предусмотрено обязательными нормами применимого права."
        ]
      },
      {
        "h": "4. Личный кабинет и получение файлов",
        "p": [
          "4.1. Сразу после оплаты предоставляется доступ в личный кабинет с данными о тарифе, сроке, выданных моделях и остатке лимита. Лицензиат выбирает конкретную модель и запрашивает ссылку на нужный файл. Лицензиар незамедлительно направляет персональную ссылку на электронную почту, указанную в кабинете. Без запроса ссылки на модели не направляются.",
          "4.2. Отправка действующей ссылки на файл по запросу Лицензиата приравнивается к скачиванию и считается выдачей модели. Открытие письма, переход по ссылке и фактическая загрузка не требуются. Выдачу подтверждает запись об успешной отправке с указанием времени, адресата, модели и файла.",
          "4.3. Сам запрос, неудачная отправка и отправка нерабочей ссылки выдачей не считаются. Если письмо не пришло, ссылка истекла или файл недоступен, Лицензиат может повторить запрос либо обратиться в поддержку. Лицензиар восстанавливает доступ без доплаты.",
          "4.4. Лимит уменьшается на одну модель при её первой выдаче. Получение других файлов из той же карточки и повторная выдача ранее полученной модели в период непрерывной подписки на том же тарифе лимит не уменьшают.",
          "4.5. После исчерпания лимита можно отдельно оплатить дополнительные модели. Эта покупка не продлевает подписку и не повторяется автоматически. Неиспользованный лимит на следующий месяц не переносится.",
          "4.6. На модели и коллекции моделей, приобретённые за отдельную плату в рамках настоящей лицензии, распространяются все условия действующей подписки по выбранному тарифу. Это правило применяется к каждой модели в составе коллекции."
        ]
      },
      {
        "h": "5. Права на модели и напечатанные изделия",
        "p": [
          "5.1. Цель покупки. Оплачивая тариф «Коммерческий», Лицензиат подтверждает, что приобретает лицензию для предпринимательской деятельности, направленной на систематическое получение прибыли от продажи изделий. При такой цели к отношениям сторон не применяется Закон Российской Федерации «О защите прав потребителей». Учитывается фактическая цель покупки.",
          "5.2. Лицензиат вправе скачать файл, сохранить на своём устройстве, открыть и подготовить к печати. На тарифах с лимитом права на модель возникают при выдаче по пункту 4.2 и фиксируются в истории выдач. Тариф «VIP» охватывает весь каталог с момента оплаты, а новые модели — с момента публикации.",
          "5.3. Печать. Лицензиар разрешает воспроизводить модель в виде изделий в пределах тарифа. Лицензиат печатает их самостоятельно на оборудовании под своим контролем. Допустимы необходимые технические копии, подготовка управляющего кода и настройка печати без изменения формы, размеров и деталей модели.",
          "5.4. Личная подписка. Печатать изделия можно только для себя. Запрещены передача изделий другим лицам, продажа, прокат, платная печать на заказ, использование в предпринимательской деятельности и рекламе.",
          "5.5. Тарифы «Коммерческий» и «VIP». Лицензиат вправе печатать изделия, публично показывать их, предлагать и продавать на заявленных площадках. Для рекламы и карточек товаров можно фотографировать свои изделия, воспроизводить эти фотографии и доводить их до всеобщего сведения. О новых площадках Лицензиат сообщает до начала продаж на них.",
          "5.6. Территория. Скачивание, печать, реклама, продажа и доставка допустимы только на территории лицензии. По тарифу «Коммерческий» в Российской Федерации запрещено любое использование моделей, в том числе печать для экспорта, предложения для российского рынка и доставка в Российскую Федерацию. Регистрация магазина за рубежом и продажа через посредника этих ограничений не снимают."
        ]
      },
      {
        "h": "6. Статус партнёра и права на медиаматериалы",
        "p": [
          "6.1. С момента оплаты тарифа «VIP» Лицензиат получает статус партнёра Sloyka Club на период действия лицензии. В течение двух рабочих дней с даты оплаты Лицензиар включает его в реестр партнёров. Партнёр вправе указывать свой статус, но не вправе представлять Лицензиара или отдельно использовать его логотип.",
          "6.2. Партнёр вправе использовать фотографии из карточек моделей на Сайте, а также фото, видео, графику и другие медиаматериалы, опубликованные Лицензиаром в открытом доступе на официальных страницах Sloyka и Sloyka Club в социальных сетях. Материал определяется по ссылке на карточку модели или публикацию.",
          "6.3. В период действия лицензии партнёр вправе воспроизводить, публично показывать и доводить эти материалы до всеобщего сведения на своих страницах в социальных сетях, в карточках товаров и рекламе соответствующих изделий на согласованной территории. Материалы размещаются без изменений, с сохранением сведений об авторстве и водяных знаков.",
          "6.4. Продажа медиаматериалов и передача прав на них запрещены. Лицензия не охватывает материалы третьих лиц, включая музыку, если Лицензиар не вправе разрешать их использование."
        ]
      },
      {
        "h": "7. Согласие на рекуррентные платежи",
        "p": [
          "7.1. По умолчанию подписка оформляется с автоматическим ежемесячным продлением. Плательщик подтверждает согласие на периодические списания кнопкой «Оплатить подписку с автопродлением» либо равнозначной кнопкой на языке заказа. Рядом с кнопкой размещаются условия списаний и текст согласия. Порядок отключения установлен пунктом 7.4.",
          "7.2. Текст согласия плательщика",
          "«Я разрешаю Максимову Сергею Игоревичу через платёжный сервис, указанный в моём заказе, ежемесячно списывать стоимость подписки Sloyka Club с выбранного мной средства платежа без подтверждения каждой операции. До оплаты мне показаны тариф, сумма, валюта и дата первого автоплатежа. Даты следующих списаний определяются по пункту 3.3. Согласие действует до отзыва или прекращения подписки. Я могу отключить автопродление и запретить использование платёжных данных в личном кабинете или через поддержку Сайта. Согласие не распространяется на дополнительные покупки».",
          "7.3. Лицензиар фиксирует дату и время подтверждения, редакцию согласия, данные заказа и идентификатор способа оплаты. Полные реквизиты карты плательщик вводит на стороне платёжного сервиса.",
          "7.4. Плательщик может в любое время отключить автопродление или запретить использование ранее предоставленных реквизитов счёта либо средства платежа. Оба действия доступны в личном кабинете и по электронной почте поддержки. При получении отказа Лицензиар незамедлительно прекращает соответствующие списания, передаёт распоряжение сервису и направляет подтверждение плательщику. Для возобновления автоплатежей после отказа требуется новое согласие.",
          "7.5. Для изменения тарифа, суммы или валюты автоплатежа требуется новое подтверждение плательщика. Если очередной платёж не прошёл, новый период не начинается и задолженность за него не образуется."
        ]
      },
      {
        "h": "8. Продление и окончание лицензии",
        "p": [
          "8.1. Отключение автопродления сохраняет оплаченную лицензию до конца периода. При непрерывном продлении того же тарифа права на все ранее выданные модели, включая дополнительные, сохраняются сверх нового месячного лимита. При смене тарифа или перерыве прежние права прекращаются. Для использования модели её нужно получить на новых условиях.",
          "8.2. С момента прекращения лицензии Лицензиат обязан прекратить печать, рекламу и продажу изделий, снять предложения со всех площадок, удалить файлы моделей, управляющий код и технические копии. Партнёр также удаляет копии медиаматериалов Лицензиара и снимает их со всех своих площадок, включая социальные сети. Распродажа остатков запрещена независимо от даты печати. Изготовленные для себя вещи можно оставить для личного использования.",
          "8.3. По окончании лицензии Лицензиар отключает ссылки на файлы, исключает Лицензиата из реестра партнёров и снимает публичную запись о нём. Лицензиат немедленно удаляет все упоминания о действующем партнёрском статусе."
        ]
      },
      {
        "h": "9. Защита исключительных прав",
        "p": [
          "9.1. На любом тарифе запрещено передавать, продавать, сдавать в аренду и публиковать модели и файлы целиком или частично, включая архивы, исходники, проекты слайсера и управляющий код. Нельзя выдавать сублицензии, передавать файлы сервисам печати, делиться аккаунтом или персональными ссылками.",
          "Запрещены любые изменения и переработка модели, включая изменение масштаба, геометрии и деталей, создание производных моделей, снятие копий с изделий и удаление данных об авторстве или лицензии. Любое воспроизведение за пределами разделов 5 и 6 запрещено, кроме случаев свободного использования по закону.",
          "При нарушении Лицензиат обязан немедленно прекратить незаконное использование и удалить материалы, размещённые с нарушением лицензии. Правообладатель вправе требовать возмещения убытков либо предусмотренной законом компенсации."
        ]
      },
      {
        "h": "10. Ответственность сторон",
        "p": [
          "10.1. Лицензиар отвечает за наличие прав на модели и медиаматериалы, предоставляемые по договору, доступность каталога и соответствие файлов описанию. Лицензиат отвечает за выбор материалов, настройку принтера и безопасность своих изделий. Лицензия не подтверждает их пригодность для контакта с пищевыми продуктами.",
          "10.2. Лицензиат соблюдает требования стран производства и реализации изделий. Одобрение территории не заменяет обязательных разрешений и документов о соответствии."
        ]
      },
      {
        "h": "11. Персональные данные",
        "p": [
          "11.1. Лицензиар обрабатывает данные аккаунта, заказов, платежей и выдачи файлов для исполнения договора и рассмотрения обращений согласно политике Сайта.",
          "11.2. Публикация персональных данных партнёра в открытом каталоге требует отдельного согласия на распространение. Отказ не лишает статуса партнёра."
        ]
      },
      {
        "h": "12. Применимое право и разрешение споров",
        "p": [
          "12.1. Стороны выбирают право Российской Федерации. Оно имеет приоритет при заключении, толковании, исполнении и прекращении договора, в том числе с иностранными Лицензиатами и при использовании моделей за рубежом.",
          "12.2. Стороны согласовали договорную территориальную подсудность споров из настоящего договора. В зависимости от категории дела и цены иска спор рассматривает Выборгский районный суд города Санкт‑Петербурга либо мировой судья судебного участка № 26 Санкт‑Петербурга в пределах установленной законом компетенции.",
          "12.3. Соглашение не изменяет родовую и исключительную подсудность. Сохраняются применимые обязательные гарантии страны места жительства потребителя и его право на выбор суда в предусмотренных законом случаях.",
          "12.4. Изменения оферты не затрагивают оплаченный период без согласия сторон."
        ]
      },
      {
        "h": "13. Реквизиты и обращения",
        "p": [
          "13.1. Максимов Сергей Игоревич, плательщик налога на профессиональный доход. ИНН 780250001600. Адрес — Российская Федерация (Россия), г. Санкт-Петербург, проспект Художников, д. 14, кв. 449. Обращения принимаются в личном кабинете и по адресу электронной почты поддержки, указанному на Сайте"
        ]
      }
    ]
  },
  "en": {
    "title": "3D Model License Agreement",
    "subtitle": "Sloyka Club Public Offer",
    "sections": [
      {
        "h": "1. Subject of the agreement and acceptance of the offer",
        "p": [
          "1.1. Sergey Igorevich Maksimov (the Licensor) offers citizens of Russia and other countries, stateless persons, entrepreneurs and legal entities of any country (Licensees) to conclude an agreement on the website sloyka-home.ru (the Website).",
          "1.2. For a fee, the Licensor opens access to the Sloyka Club catalogue and grants a simple (non-exclusive) license. On all plans, including “VIP”, the Licensor retains the right to grant licenses to other persons.",
          "1.3. A Model is a three-dimensional work in one or more files, including STL or 3MF. Its name, identifier, image, contents and file formats are stated on the model page. A Product is its physical copy made on a 3D printer.",
          "1.4. The Licensee provides an email address, country and plan. To sell Products, the sales platforms are provided. An organisation acts through its representative.",
          "1.5. Full payment for the chosen plan constitutes acceptance of the offer. The agreement is concluded at the moment of payment. Payment is confirmed by a message from the payment service."
        ]
      },
      {
        "h": "2. Plans and scope of rights",
        "p": [
          "2.1. “Personal subscription” plan. The plan includes 5 models per month. Up to 5 more models can be obtained in the same month for a separate fee. Printing is allowed in all countries, including the Russian Federation, solely for the Licensee’s own non-commercial use. Selling Products or transferring them to others is prohibited.",
          "2.2. “Commercial” plan. The plan includes 10 models per month. Up to 10 more models can be obtained in the same month for a separate fee. Using the models, printing, advertising and selling Products is allowed only outside the Russian Federation. Printing in the Russian Federation is prohibited, including for subsequent export.",
          "2.3. “VIP” plan. The Licensee submits an application listing the countries and sales platforms. Payment becomes available after the Licensor’s written approval. From the moment of payment the Licensee receives partner status for the term of the license and access to the whole catalogue without limits or extra fees for individual models. Printing, advertising and selling Products are allowed only in the agreed countries. Use in the Russian Federation is allowed only if it is expressly stated in the approval.",
          "2.4. Media published by the Licensor in open access on social networks, as well as photos from the model pages on the Website, may be used only on the “VIP” plan under the terms of section 6. Other plans allow only viewing these materials.",
          "2.5. Transferring, reselling and modifying model files are prohibited on all plans. Printing, selling Products and using media materials are allowed only within the plan and the term of the license."
        ]
      },
      {
        "h": "3. Fee and subscription term",
        "p": [
          "3.1. The monthly license fee equals the price of the chosen plan in the paid order. It includes access to the catalogue and all rights under the plan. The price of an additional model is stated in a separate order. No percentage of Product sales is charged.",
          "3.2. The agreement includes the terms of the paid order, the accepted version of the offer, the model pages and the approved partner application, if one was submitted. A receipt is issued as required by law.",
          "3.3. The first month starts at payment and ends at the same time on the corresponding date of the following month. If there is no such date, the last day of that month applies. On renewal, the calculation is made from the original payment date. Period boundaries are shown in the account in Moscow time.",
          "3.4. When a charge under section 7 succeeds, the subscription is renewed for a month without interruption. The limit is refreshed at the start of each paid month. After a break, the term is counted from the new payment.",
          "3.5. Rights to a specific model arise under clause 5.2 and end together with the subscription. This also applies to additional models.",
          "3.6. The fee is charged for the opportunity to obtain and use models. If the Licensor has provided access, the monthly fee is not recalculated even if the Licensee requested no links or used the limit only partly. Mandatory rules of applicable law may provide otherwise."
        ]
      },
      {
        "h": "4. Account and receiving files",
        "p": [
          "4.1. Immediately after payment, access to the personal account is provided, with data on the plan, term, models issued and remaining limit. The Licensee chooses a specific model and requests a link to the required file. The Licensor promptly sends a personal link to the email address stated in the account. Links to models are not sent without a request.",
          "4.2. Sending a working file link at the Licensee’s request is equivalent to downloading and counts as issuing the model. Opening the email, following the link or actually downloading is not required. Issuance is confirmed by a record of successful sending showing the time, recipient, model and file.",
          "4.3. A request alone, a failed sending or sending a non-working link does not count as issuance. If the email did not arrive, the link has expired or the file is unavailable, the Licensee may repeat the request or contact support. The Licensor restores access at no extra charge.",
          "4.4. The limit decreases by one model when it is issued for the first time. Receiving other files from the same model page and re-issuing a previously obtained model during an uninterrupted subscription on the same plan do not reduce the limit.",
          "4.5. Once the limit is used up, additional models can be paid for separately. This purchase does not renew the subscription and does not repeat automatically. Unused limit does not carry over to the next month.",
          "4.6. All terms of the current subscription under the chosen plan apply to models and model collections purchased separately under this license. This rule applies to every model in a collection."
        ]
      },
      {
        "h": "5. Rights to models and printed Products",
        "p": [
          "5.1. Purpose of purchase. By paying for the “Commercial” plan, the Licensee confirms that the license is acquired for business activity aimed at systematically making a profit from selling Products. With this purpose, the Russian Law “On Protection of Consumer Rights” does not apply to the relationship of the parties. The actual purpose of the purchase is taken into account.",
          "5.2. The Licensee may download a file, store it on their device, open it and prepare it for printing. On plans with a limit, rights to a model arise upon issuance under clause 4.2 and are recorded in the issuance history. The “VIP” plan covers the whole catalogue from the moment of payment, and new models from the moment of publication.",
          "5.3. Printing. The Licensor permits reproducing the model as Products within the plan. The Licensee prints them on their own on equipment under their control. Necessary technical copies, preparation of control code (G-code) and print settings are allowed without changing the form, dimensions or details of the model.",
          "5.4. Personal subscription. Products may be printed only for oneself. Transferring Products to others, selling, renting, paid printing to order, use in business and advertising are prohibited.",
          "5.5. “Commercial” and “VIP” plans. The Licensee may print Products, show them publicly, offer and sell them on the declared platforms. For advertising and product listings, the Licensee may photograph their Products, reproduce these photos and make them available to the public. The Licensee notifies of new platforms before starting sales there.",
          "5.6. Territory. Downloading, printing, advertising, selling and delivery are allowed only within the territory of the license. Under the “Commercial” plan any use of the models in the Russian Federation is prohibited, including printing for export, offers for the Russian market and delivery to the Russian Federation. Registering a shop abroad or selling through an intermediary does not lift these restrictions."
        ]
      },
      {
        "h": "6. Partner status and rights to media materials",
        "p": [
          "6.1. From the moment of paying for the “VIP” plan, the Licensee receives Sloyka Club partner status for the term of the license. Within two business days from payment, the Licensor adds them to the register of partners. The partner may state their status but may not represent the Licensor or use its logo separately.",
          "6.2. The partner may use photos from the model pages on the Website, as well as photos, videos, graphics and other media materials published by the Licensor in open access on the official Sloyka and Sloyka Club social media pages. A material is identified by a link to the model page or publication.",
          "6.3. During the term of the license, the partner may reproduce, publicly show and make these materials available to the public on their social media pages, in product listings and in advertising of the corresponding Products within the agreed territory. Materials are posted unchanged, keeping authorship information and watermarks.",
          "6.4. Selling media materials and transferring rights to them are prohibited. The license does not cover third-party materials, including music, if the Licensor has no right to permit their use."
        ]
      },
      {
        "h": "7. Consent to recurring payments",
        "p": [
          "7.1. By default, the subscription is set up with automatic monthly renewal. The payer confirms consent to periodic charges with the button “Pay for the subscription with auto-renewal” or an equivalent button in the language of the order. The terms of charges and the consent text are placed next to the button. The procedure for turning it off is set out in clause 7.4.",
          "7.2. Text of the payer’s consent",
          "“I authorise Sergey Igorevich Maksimov, through the payment service stated in my order, to charge the Sloyka Club subscription price monthly to the payment method I have chosen without confirming each transaction. Before payment I was shown the plan, amount, currency and the date of the first automatic payment. The dates of subsequent charges are determined under clause 3.3. The consent is valid until withdrawn or until the subscription ends. I can turn off auto-renewal and prohibit the use of my payment details in my account or through the Website’s support. The consent does not apply to additional purchases.”",
          "7.3. The Licensor records the date and time of confirmation, the version of the consent, the order data and the payment method identifier. The payer enters the full card details on the payment service’s side.",
          "7.4. The payer may at any time turn off auto-renewal or prohibit the use of previously provided account or payment method details. Both actions are available in the personal account and by support email. Upon receiving the refusal, the Licensor promptly stops the corresponding charges, passes the instruction to the service and sends a confirmation to the payer. A new consent is required to resume automatic payments after a refusal.",
          "7.5. A new confirmation from the payer is required to change the plan, amount or currency of the automatic payment. If a regular payment fails, a new period does not start and no debt arises for it."
        ]
      },
      {
        "h": "8. Renewal and end of the license",
        "p": [
          "8.1. Turning off auto-renewal keeps the paid license until the end of the period. With uninterrupted renewal of the same plan, rights to all previously issued models, including additional ones, are kept on top of the new monthly limit. When the plan changes or after a break, the previous rights end. To use a model, it must be obtained under the new terms.",
          "8.2. From the moment the license ends, the Licensee must stop printing, advertising and selling Products, remove offers from all platforms, and delete the model files, control code and technical copies. A partner also deletes copies of the Licensor’s media materials and removes them from all their platforms, including social networks. Selling off remaining stock is prohibited regardless of the printing date. Items made for oneself may be kept for personal use.",
          "8.3. When the license ends, the Licensor disables file links, removes the Licensee from the register of partners and takes down the public record about them. The Licensee immediately removes all mentions of an active partner status."
        ]
      },
      {
        "h": "9. Protection of exclusive rights",
        "p": [
          "9.1. On any plan it is prohibited to transfer, sell, rent out or publish models and files in whole or in part, including archives, source files, slicer projects and control code. Sublicensing, passing files to printing services, sharing an account or personal links are prohibited.",
          "Any modification or adaptation of the model is prohibited, including changing scale, geometry and details, creating derivative models, copying from Products and removing authorship or license information. Any reproduction outside sections 5 and 6 is prohibited, except for free use permitted by law.",
          "In case of a violation, the Licensee must immediately stop the unlawful use and delete materials posted in breach of the license. The right holder may claim damages or the compensation provided by law."
        ]
      },
      {
        "h": "10. Liability of the parties",
        "p": [
          "10.1. The Licensor is responsible for having the rights to the models and media materials provided under the agreement, for the availability of the catalogue and for the files matching their description. The Licensee is responsible for the choice of materials, printer settings and the safety of their Products. The license does not confirm their suitability for contact with food.",
          "10.2. The Licensee complies with the requirements of the countries where Products are made and sold. Approval of a territory does not replace mandatory permits and conformity documents."
        ]
      },
      {
        "h": "11. Personal data",
        "p": [
          "11.1. The Licensor processes account, order, payment and file issuance data to perform the agreement and handle requests in accordance with the Website’s policy.",
          "11.2. Publishing a partner’s personal data in the open catalogue requires a separate consent to dissemination. Refusal does not deprive the partner of partner status."
        ]
      },
      {
        "h": "12. Applicable law and dispute resolution",
        "p": [
          "12.1. The parties choose the law of the Russian Federation. It prevails in the conclusion, interpretation, performance and termination of the agreement, including with foreign Licensees and when models are used abroad.",
          "12.2. The parties have agreed on contractual territorial jurisdiction for disputes under this agreement. Depending on the category of the case and the amount of the claim, the dispute is heard by the Vyborgsky District Court of Saint Petersburg or by the magistrate of judicial district No. 26 of Saint Petersburg within the competence established by law.",
          "12.3. This agreement does not change subject-matter or exclusive jurisdiction. Applicable mandatory guarantees of the consumer’s country of residence and the consumer’s right to choose a court in cases provided by law are preserved.",
          "12.4. Changes to the offer do not affect a paid period without the consent of the parties."
        ]
      },
      {
        "h": "13. Details and contacts",
        "p": [
          "13.1. Sergey Igorevich Maksimov, payer of the professional income tax. INN 780250001600. Address — Russian Federation (Russia), Saint Petersburg, Khudozhnikov Avenue, 14, apt. 449. Requests are accepted in the personal account and at the support email address stated on the Website."
        ]
      }
    ]
  }
};

/** Текст согласия плательщика на автоплатежи (п. 7.2) — показывается у кнопки оплаты подписки */
export const CONSENT_TEXT: Record<Lang, string> = {
  ru: OFFER.ru.sections[6].p[2].replace(/^«|»$/g, ""),
  en: OFFER.en.sections[6].p[2].replace(/^“|”$/g, ""),
};
