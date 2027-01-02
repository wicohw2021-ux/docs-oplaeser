"use strict";
// Øvesætninger pr. sprog: [dansk, oversættelse, flere gode svar...]. Det første svar er det, der læses op.
const THEMES = {en: {
  "Hilsner og småsnak": [
    ["Hej, hvordan har du det?", "Hi, how are you?", "Hello, how are you?"],
    ["Det går fint, tak. Hvad med dig?", "I'm fine, thanks. And you?", "I'm fine, thank you. How about you?", "I'm doing well, thanks. What about you?"],
    ["Jeg hedder Anna.", "My name is Anna.", "I'm Anna."],
    ["Det er hyggeligt at møde dig.", "It's nice to meet you.", "Nice to meet you.", "Pleased to meet you."],
    ["Hvor kommer du fra?", "Where are you from?", "Where do you come from?"],
    ["Jeg kommer fra Danmark.", "I'm from Denmark.", "I come from Denmark."],
    ["Hvad arbejder du med?", "What do you do for a living?", "What do you do?", "What do you work with?"],
    ["Sikke et dejligt vejr i dag.", "What lovely weather today.", "What nice weather today.", "The weather is lovely today."],
    ["Hav en god dag.", "Have a nice day.", "Have a good day."],
    ["Vi ses i morgen.", "See you tomorrow."]
  ],
  "Når det driller": [
    ["Undskyld, jeg forstår det ikke.", "Sorry, I don't understand.", "I'm sorry, I don't understand."],
    ["Kan du sige det igen?", "Could you say that again?", "Can you say that again?", "Can you repeat that?", "Could you repeat that?"],
    ["Kan du tale lidt langsommere?", "Could you speak a little more slowly?", "Can you speak a little slower?", "Could you speak a bit more slowly?", "Can you talk a little slower?"],
    ["Hvad betyder det ord?", "What does that word mean?", "What does this word mean?"],
    ["Hvordan siger man det på engelsk?", "How do you say that in English?", "How do you say it in English?"],
    ["Taler du dansk?", "Do you speak Danish?"],
    ["Mit engelsk er lidt rustent.", "My English is a little rusty.", "My English is a bit rusty."],
    ["Kan du skrive det ned?", "Could you write it down?", "Can you write it down?", "Can you write that down?"]
  ],
  "Restaurant og café": [
    ["Et bord til to, tak.", "A table for two, please."],
    ["Må vi se menukortet?", "May we see the menu?", "Can we see the menu?", "Could we see the menu?"],
    ["Hvad kan du anbefale?", "What do you recommend?", "What can you recommend?", "What would you recommend?"],
    ["Jeg vil gerne have en kop kaffe.", "I'd like a cup of coffee.", "I would like a cup of coffee, please.", "I'd like to have a cup of coffee."],
    ["Jeg er allergisk over for nødder.", "I'm allergic to nuts."],
    ["Kan vi få regningen?", "Could we have the bill?", "Can we have the bill?", "Can we get the bill?", "Can we have the check?", "Could we get the bill?"],
    ["Det smagte dejligt.", "It was delicious.", "It tasted lovely.", "It tasted delicious."],
    ["Må jeg få et glas vand?", "May I have a glass of water?", "Can I have a glass of water?", "Could I have a glass of water?"]
  ],
  "På rejse": [
    ["Hvor ligger togstationen?", "Where is the train station?"],
    ["Hvornår kører det næste tog?", "When does the next train leave?", "When is the next train?"],
    ["Jeg har reserveret et værelse.", "I have booked a room.", "I have reserved a room.", "I've got a room booked.", "I booked a room."],
    ["Hvornår serveres morgenmaden?", "When is breakfast served?", "What time is breakfast served?", "What time is breakfast?"],
    ["Kan du vise mig det på kortet?", "Can you show me on the map?", "Could you show me on the map?", "Can you show it to me on the map?"],
    ["Jeg er faret vild.", "I'm lost.", "I am lost.", "I've got lost."],
    ["Hvor langt er der til lufthavnen?", "How far is it to the airport?", "How far is the airport?"],
    ["Hvor er toilettet?", "Where is the toilet?", "Where is the bathroom?", "Where is the restroom?"],
    ["Vil du tage et billede af os?", "Would you take a picture of us?", "Will you take a picture of us?", "Could you take a photo of us?", "Can you take a picture of us?"]
  ],
  "Indkøb": [
    ["Hvad koster den?", "How much is it?", "How much does it cost?", "How much is this?", "What does it cost?"],
    ["Jeg kigger bare, tak.", "I'm just looking, thanks.", "I'm just looking, thank you.", "I'm just browsing, thanks."],
    ["Må jeg prøve den?", "Can I try it on?", "May I try it on?", "Could I try it on?"],
    ["Har I den i en større størrelse?", "Do you have it in a larger size?", "Do you have this in a bigger size?", "Do you have it in a bigger size?"],
    ["Kan jeg betale med kort?", "Can I pay by card?", "Can I pay with a card?", "Do you take cards?"],
    ["Jeg tager den.", "I'll take it."],
    ["Må jeg få kvitteringen?", "Can I have the receipt?", "May I have the receipt?", "Could I have the receipt?", "Can I get the receipt?"],
    ["Hvornår lukker I?", "When do you close?", "What time do you close?"]
  ],
  "Hos lægen": [
    ["Jeg har brug for en læge.", "I need a doctor.", "I need to see a doctor."],
    ["Jeg har ondt i maven.", "I have a stomach ache.", "My stomach hurts.", "I've got a stomach ache."],
    ["Det gør ondt her.", "It hurts here."],
    ["Jeg har haft feber siden i går.", "I've had a fever since yesterday.", "I have had a temperature since yesterday."],
    ["Jeg tager medicin hver dag.", "I take medicine every day.", "I take medication every day."],
    ["Hvor er det nærmeste apotek?", "Where is the nearest pharmacy?", "Where is the closest pharmacy?", "Where is the nearest chemist?"],
    ["Ring efter en ambulance!", "Call an ambulance!"]
  ]
}, ru: {
  "Hilsner og småsnak": [
    ["Hej!", "Здравствуйте!", "Привет!", "Добрый день!"],
    ["Hvordan har du det?", "Как у вас дела?", "Как дела?", "Как поживаете?", "Как у тебя дела?", "Как вы?"],
    ["Det går fint, tak. Hvad med dig?", "Хорошо, спасибо. А у вас?", "Всё хорошо, спасибо. А у вас?", "Хорошо, спасибо. А у тебя?"],
    ["Jeg hedder Anna.", "Меня зовут Анна."],
    ["Det er hyggeligt at møde dig.", "Очень приятно.", "Приятно познакомиться.", "Очень приятно познакомиться."],
    ["Hvor kommer du fra?", "Откуда вы?", "Откуда ты?", "Вы откуда?"],
    ["Jeg kommer fra Danmark.", "Я из Дании."],
    ["Mange tak.", "Большое спасибо.", "Спасибо большое."],
    ["Hav en god dag.", "Хорошего дня.", "Хорошего вам дня."],
    ["Vi ses i morgen.", "До завтра.", "Увидимся завтра."],
    ["Farvel.", "До свидания."]
  ],
  "Når det driller": [
    ["Undskyld, jeg forstår det ikke.", "Извините, я не понимаю.", "Простите, я не понимаю."],
    ["Kan du sige det igen?", "Повторите, пожалуйста.", "Вы можете повторить?", "Можете повторить?"],
    ["Kan du tale lidt langsommere?", "Говорите, пожалуйста, медленнее.", "Вы можете говорить медленнее?", "Можете говорить помедленнее?", "Говорите помедленнее, пожалуйста."],
    ["Hvad betyder det ord?", "Что значит это слово?", "Что означает это слово?"],
    ["Hvordan siger man det på russisk?", "Как это сказать по-русски?", "Как это будет по-русски?"],
    ["Taler du engelsk?", "Вы говорите по-английски?", "Ты говоришь по-английски?"],
    ["Jeg taler kun lidt russisk.", "Я немного говорю по-русски.", "Я говорю по-русски только немного."],
    ["Kan du skrive det ned?", "Напишите, пожалуйста.", "Вы можете это написать?", "Можете это записать?", "Запишите, пожалуйста."]
  ],
  "Restaurant og café": [
    ["Et bord til to, tak.", "Столик на двоих, пожалуйста.", "Стол на двоих, пожалуйста."],
    ["Må vi se menukortet?", "Можно меню, пожалуйста?", "Можно меню?", "Можно посмотреть меню?"],
    ["Hvad kan du anbefale?", "Что вы посоветуете?", "Что вы порекомендуете?", "Что вы рекомендуете?"],
    ["En kop kaffe, tak.", "Чашку кофе, пожалуйста.", "Кофе, пожалуйста."],
    ["Jeg er allergisk over for nødder.", "У меня аллергия на орехи."],
    ["Regningen, tak.", "Счёт, пожалуйста.", "Можно счёт, пожалуйста."],
    ["Det smagte dejligt.", "Было очень вкусно.", "Очень вкусно."],
    ["Et glas vand, tak.", "Стакан воды, пожалуйста."]
  ],
  "På rejse": [
    ["Hvor ligger togstationen?", "Где находится вокзал?", "Где вокзал?"],
    ["Hvornår kører det næste tog?", "Когда следующий поезд?", "Когда отправляется следующий поезд?"],
    ["Jeg har reserveret et værelse.", "У меня забронирован номер.", "Я забронировал номер.", "Я забронировала номер."],
    ["Hvornår serveres morgenmaden?", "Во сколько завтрак?", "Когда завтрак?"],
    ["Kan du vise mig det på kortet?", "Покажите, пожалуйста, на карте.", "Вы можете показать на карте?"],
    ["Hvor langt er der til lufthavnen?", "Как далеко до аэропорта?", "Далеко до аэропорта?"],
    ["Hvor er toilettet?", "Где туалет?", "Где находится туалет?"],
    ["Hvor er metroen?", "Где метро?", "Где находится метро?"],
    ["Kan du hjælpe mig?", "Вы можете мне помочь?", "Помогите мне, пожалуйста.", "Можете мне помочь?"]
  ],
  "Indkøb": [
    ["Hvad koster det?", "Сколько это стоит?", "Сколько стоит?"],
    ["Jeg kigger bare, tak.", "Я просто смотрю, спасибо."],
    ["Må jeg prøve den?", "Можно примерить?", "Можно это примерить?"],
    ["Har I en større størrelse?", "У вас есть размер побольше?", "Есть размер побольше?", "У вас есть больший размер?"],
    ["Kan jeg betale med kort?", "Можно оплатить картой?", "Можно заплатить картой?"],
    ["Jeg tager den.", "Я это возьму.", "Я возьму это.", "Я беру."],
    ["Det er for dyrt.", "Это слишком дорого."],
    ["Hvornår lukker I?", "Когда вы закрываетесь?", "Во сколько вы закрываетесь?"]
  ],
  "Hos lægen": [
    ["Jeg har brug for en læge.", "Мне нужен врач.", "Мне нужен доктор."],
    ["Jeg har ondt i maven.", "У меня болит живот."],
    ["Det gør ondt her.", "Болит здесь.", "Здесь болит.", "У меня болит здесь."],
    ["Jeg har feber.", "У меня температура.", "У меня высокая температура."],
    ["Jeg tager medicin hver dag.", "Я принимаю лекарства каждый день.", "Я каждый день принимаю лекарства."],
    ["Hvor er det nærmeste apotek?", "Где ближайшая аптека?", "Где находится ближайшая аптека?"],
    ["Ring efter en ambulance!", "Вызовите скорую помощь!", "Вызовите скорую!"]
  ]
}};

// Faste vendinger, som en ord for ord-oversættelse rammer forkert.
const IDIOMS = {
  "da-ru": {
    "hej": "Здравствуйте!", "goddag": "Добрый день!", "godmorgen": "Доброе утро!", "godaften": "Добрый вечер!", "godnat": "Спокойной ночи!", "farvel": "До свидания!", "hej hej": "Пока!", "vi ses": "Увидимся!",
    "tak": "Спасибо.", "mange tak": "Большое спасибо.", "tusind tak": "Огромное спасибо.", "tak for hjælpen": "Спасибо за помощь.", "selv tak": "Пожалуйста.", "det var så lidt": "Не за что.",
    "velbekomme": "Приятного аппетита!", "tak for mad": "Спасибо, было очень вкусно.", "skål": "За здоровье!", "undskyld": "Извините.", "undskyld mig": "Извините.", "værsgo": "Пожалуйста.", "vær så god": "Пожалуйста.",
    "god bedring": "Выздоравливайте!", "tillykke med fødselsdagen": "С днём рождения!", "glædelig jul": "С Рождеством!", "godt nytår": "С Новым годом!", "held og lykke": "Удачи!", "hyg dig": "Хорошо провести время!",
    "det er hyggeligt at møde dig": "Очень приятно познакомиться.", "hyggeligt at møde dig": "Очень приятно познакомиться.", "regningen tak": "Счёт, пожалуйста."
  },
  "ru-da": {
    "здравствуйте": "Goddag!", "привет": "Hej!", "добрый день": "Goddag!", "доброе утро": "Godmorgen!", "добрый вечер": "Godaften!", "спокойной ночи": "Godnat!", "до свидания": "Farvel!", "пока": "Hej hej!",
    "спасибо": "Tak.", "большое спасибо": "Mange tak.", "спасибо большое": "Mange tak.", "пожалуйста": "Værsgo.", "не за что": "Det var så lidt.", "приятного аппетита": "Velbekomme!", "извините": "Undskyld.", "простите": "Undskyld.",
    "очень приятно": "Det er hyggeligt at møde dig.", "приятно познакомиться": "Det er hyggeligt at møde dig.", "очень приятно познакомиться": "Det er hyggeligt at møde dig.", "за здоровье": "Skål!", "на здоровье": "Velbekomme!",
    "удачи": "Held og lykke!", "с днем рождения": "Tillykke med fødselsdagen!", "с новым годом": "Godt nytår!", "как дела": "Hvordan går det?", "всего доброго": "Hav det godt!", "до завтра": "Vi ses i morgen!",
    "сколько это стоит": "Hvad koster det?", "счет пожалуйста": "Regningen, tak.", "выздоравливайте": "God bedring!", "хорошего дня": "Hav en god dag!", "конечно": "Selvfølgelig.", "ничего страшного": "Det gør ikke noget."
  },
  "da-en": {
    "selv tak": "You're welcome.", "det var så lidt": "You're welcome.", "velbekomme": "Enjoy your meal.", "tak for mad": "Thank you, that was a lovely meal.",
    "tak for sidst": "Thank you for the last time we met.", "hyg dig": "Have a nice time.", "skål": "Cheers!", "god bedring": "Get well soon.",
    "tillykke med fødselsdagen": "Happy birthday!", "glædelig jul": "Merry Christmas!", "godt nytår": "Happy New Year!", "værsgo": "Here you go.",
    "vær så god": "Here you go.", "undskyld mig": "Excuse me.", "tak for hjælpen": "Thank you for your help.", "farvel": "Goodbye.", "hej hej": "Bye-bye.",
    "vi ses": "See you.", "held og lykke": "Good luck.", "kom godt hjem": "Get home safely.", "mange tak": "Thank you very much.", "tusind tak": "Thank you so much."
  },
  "en-da": {
    "youre welcome": "Selv tak.", "you are welcome": "Selv tak.", "cheers": "Skål!", "excuse me": "Undskyld.", "bless you": "Prosit.", "no problem": "Det er helt i orden.",
    "no problem at all": "Det er helt i orden.", "enjoy your meal": "Velbekomme.", "here you go": "Værsgo.", "here you are": "Værsgo.", "nice to meet you": "Hyggeligt at møde dig.",
    "pleased to meet you": "Hyggeligt at møde dig.", "get well soon": "God bedring.", "happy birthday": "Tillykke med fødselsdagen!", "good luck": "Held og lykke.",
    "see you": "Vi ses.", "see you later": "Vi ses senere.", "bye": "Farvel.", "goodbye": "Farvel.", "take care": "Pas på dig selv.", "my pleasure": "Det var så lidt.",
    "how do you do": "Goddag.", "pardon": "Undskyld, hvad sagde du?", "never mind": "Det er lige meget."
  }
};
