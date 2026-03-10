CREATE DATABASE IF NOT EXISTS jokedb;
USE jokedb;

DROP TABLE IF EXISTS jokes;
DROP TABLE IF EXISTS types;

CREATE TABLE types (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE jokes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    setup VARCHAR(300) NOT NULL,
    punchline VARCHAR(300) NOT NULL,
    type VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_jokes_type
        FOREIGN KEY (type) REFERENCES types(name)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

INSERT INTO types (name) VALUES
('programming'),
('science'),
('food'),
('general'),
('technology'),
('work')
ON DUPLICATE KEY UPDATE name = name;

INSERT INTO jokes (setup, punchline, type) VALUES
('Why do programmers prefer dark mode?', 'Because light attracts bugs!', 'programming'),
('Why did the JavaScript developer wear glasses?', 'Because he couldn''t C#!', 'programming'),
('How do you comfort a JavaScript bug?', 'You console it!', 'programming'),
('Why do Java developers wear glasses?', 'Because they don''t C#!', 'programming'),
('What''s a programmer''s favorite place in the house?', 'The loo-p!', 'programming'),
('Why do programmers hate nature?', 'It has too many bugs!', 'programming'),
('How many programmers does it take to change a lightbulb?', 'None, that''s a hardware problem!', 'programming'),

('Why don''t scientists trust atoms?', 'Because they make up everything!', 'science'),
('What do you call a fish with no eyes?', 'A fsh!', 'science'),
('Why did the physics teacher break up with the biology teacher?', 'There was no chemistry!', 'science'),
('What did the thermometer say to the graduated cylinder?', 'You may have graduated, but I have many degrees!', 'science'),
('Why was the math book sad?', 'Because it had too many problems!', 'science'),

('What do you call a fake noodle?', 'An impasta!', 'food'),
('Why don''t eggs tell jokes?', 'They''d crack each other up!', 'food'),
('What do you call cheese that isn''t yours?', 'Nacho cheese!', 'food'),
('Why did the tomato turn red?', 'Because it saw the salad dressing!', 'food'),
('What do you call a bear with no teeth?', 'A gummy bear!', 'food'),

('Why did the scarecrow win an award?', 'He was outstanding in his field!', 'general'),
('What do you call a sleeping bull?', 'A bulldozer!', 'general'),
('Why don''t skeletons fight each other?', 'They don''t have the guts!', 'general'),
('What do you call a fish wearing a bowtie?', 'Sofishticated!', 'general'),
('Why did the bicycle fall over?', 'Because it was two tired!', 'general'),
('What do you call a bear in the rain?', 'A drizzly bear!', 'general'),

('Why did the smartphone go to therapy?', 'It had too many issues!', 'technology'),
('Why was the computer cold?', 'It left its Windows open!', 'technology'),
('What do you call an iPhone that isn''t kidding around?', 'Dead Sirius!', 'technology'),

('Why did the employee get fired from the calendar factory?', 'He took a day off!', 'work'),
('What''s the best thing about Switzerland?', 'I don''t know, but the flag is a big plus!', 'work');