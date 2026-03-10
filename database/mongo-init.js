db = db.getSiblingDB("jokedb");

// Drop old collections if they exist
db.types.drop();
db.jokes.drop();

// Create collections
db.createCollection("types");
db.createCollection("jokes");

// Unique index so duplicate types cannot be inserted
db.types.createIndex({ name: 1 }, { unique: true });

// Optional indexes for jokes
db.jokes.createIndex({ type: 1 });
db.jokes.createIndex({ setup: 1, punchline: 1 });

// Insert initial types
db.types.insertMany([
    { name: "programming", createdAt: new Date() },
    { name: "science", createdAt: new Date() },
    { name: "food", createdAt: new Date() },
    { name: "general", createdAt: new Date() },
    { name: "technology", createdAt: new Date() },
    { name: "work", createdAt: new Date() }
]);

// Insert initial jokes
db.jokes.insertMany([
    { setup: "Why do programmers prefer dark mode?", punchline: "Because light attracts bugs!", type: "programming", createdAt: new Date() },
    { setup: "Why did the JavaScript developer wear glasses?", punchline: "Because he couldn't C#!", type: "programming", createdAt: new Date() },
    { setup: "How do you comfort a JavaScript bug?", punchline: "You console it!", type: "programming", createdAt: new Date() },
    { setup: "Why do Java developers wear glasses?", punchline: "Because they don't C#!", type: "programming", createdAt: new Date() },
    { setup: "What's a programmer's favorite place in the house?", punchline: "The loo-p!", type: "programming", createdAt: new Date() },
    { setup: "Why do programmers hate nature?", punchline: "It has too many bugs!", type: "programming", createdAt: new Date() },
    { setup: "How many programmers does it take to change a lightbulb?", punchline: "None, that's a hardware problem!", type: "programming", createdAt: new Date() },

    { setup: "Why don't scientists trust atoms?", punchline: "Because they make up everything!", type: "science", createdAt: new Date() },
    { setup: "What do you call a fish with no eyes?", punchline: "A fsh!", type: "science", createdAt: new Date() },
    { setup: "Why did the physics teacher break up with the biology teacher?", punchline: "There was no chemistry!", type: "science", createdAt: new Date() },
    { setup: "What did the thermometer say to the graduated cylinder?", punchline: "You may have graduated, but I have many degrees!", type: "science", createdAt: new Date() },
    { setup: "Why was the math book sad?", punchline: "Because it had too many problems!", type: "science", createdAt: new Date() },

    { setup: "What do you call a fake noodle?", punchline: "An impasta!", type: "food", createdAt: new Date() },
    { setup: "Why don't eggs tell jokes?", punchline: "They'd crack each other up!", type: "food", createdAt: new Date() },
    { setup: "What do you call cheese that isn't yours?", punchline: "Nacho cheese!", type: "food", createdAt: new Date() },
    { setup: "Why did the tomato turn red?", punchline: "Because it saw the salad dressing!", type: "food", createdAt: new Date() },
    { setup: "What do you call a bear with no teeth?", punchline: "A gummy bear!", type: "food", createdAt: new Date() },

    { setup: "Why did the scarecrow win an award?", punchline: "He was outstanding in his field!", type: "general", createdAt: new Date() },
    { setup: "What do you call a sleeping bull?", punchline: "A bulldozer!", type: "general", createdAt: new Date() },
    { setup: "Why don't skeletons fight each other?", punchline: "They don't have the guts!", type: "general", createdAt: new Date() },
    { setup: "What do you call a fish wearing a bowtie?", punchline: "Sofishticated!", type: "general", createdAt: new Date() },
    { setup: "Why did the bicycle fall over?", punchline: "Because it was two tired!", type: "general", createdAt: new Date() },
    { setup: "What do you call a bear in the rain?", punchline: "A drizzly bear!", type: "general", createdAt: new Date() },

    { setup: "Why did the smartphone go to therapy?", punchline: "It had too many issues!", type: "technology", createdAt: new Date() },
    { setup: "Why was the computer cold?", punchline: "It left its Windows open!", type: "technology", createdAt: new Date() },
    { setup: "What do you call an iPhone that isn't kidding around?", punchline: "Dead Sirius!", type: "technology", createdAt: new Date() },

    { setup: "Why did the employee get fired from the calendar factory?", punchline: "He took a day off!", type: "work", createdAt: new Date() },
    { setup: "What's the best thing about Switzerland?", punchline: "I don't know, but the flag is a big plus!", type: "work", createdAt: new Date() }
]);