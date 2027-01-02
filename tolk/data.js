"use strict";
// Øvesætninger: [dansk, engelsk, flere gode svar...]. Det første engelske svar er det, der læses op.
const THEMES = {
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
};

// Faste vendinger, som en ord for ord-oversættelse rammer forkert.
const IDIOMS = {
  da: {
    "selv tak": "You're welcome.", "det var så lidt": "You're welcome.", "velbekomme": "Enjoy your meal.", "tak for mad": "Thank you, that was a lovely meal.",
    "tak for sidst": "Thank you for the last time we met.", "hyg dig": "Have a nice time.", "skål": "Cheers!", "god bedring": "Get well soon.",
    "tillykke med fødselsdagen": "Happy birthday!", "glædelig jul": "Merry Christmas!", "godt nytår": "Happy New Year!", "værsgo": "Here you go.",
    "vær så god": "Here you go.", "undskyld mig": "Excuse me.", "tak for hjælpen": "Thank you for your help.", "farvel": "Goodbye.", "hej hej": "Bye-bye.",
    "vi ses": "See you.", "held og lykke": "Good luck.", "kom godt hjem": "Get home safely.", "mange tak": "Thank you very much.", "tusind tak": "Thank you so much."
  },
  en: {
    "youre welcome": "Selv tak.", "you are welcome": "Selv tak.", "cheers": "Skål!", "excuse me": "Undskyld.", "bless you": "Prosit.", "no problem": "Det er helt i orden.",
    "no problem at all": "Det er helt i orden.", "enjoy your meal": "Velbekomme.", "here you go": "Værsgo.", "here you are": "Værsgo.", "nice to meet you": "Hyggeligt at møde dig.",
    "pleased to meet you": "Hyggeligt at møde dig.", "get well soon": "God bedring.", "happy birthday": "Tillykke med fødselsdagen!", "good luck": "Held og lykke.",
    "see you": "Vi ses.", "see you later": "Vi ses senere.", "bye": "Farvel.", "goodbye": "Farvel.", "take care": "Pas på dig selv.", "my pleasure": "Det var så lidt.",
    "how do you do": "Goddag.", "pardon": "Undskyld, hvad sagde du?", "never mind": "Det er lige meget."
  }
};
