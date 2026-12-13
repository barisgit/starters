-- AUTOINCREMENT, unlike a plain INTEGER PRIMARY KEY, never hands out the id
-- of a removed row again: an id an agent remembers names one item or none.
CREATE TABLE items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    status TEXT NOT NULL
) STRICT;
