const express = require('express');
const bodyParser = require('body-parser');
const db = require('./db');

const app = express();
//app.use(bodyParser.json());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 1. Register User + Card
app.post('/register', (req, res) => {
  console.log("Received body:", req.body);
  const { name, phone, card_uid } = req.body;

  db.run(`INSERT INTO users (name, phone) VALUES (?, ?)`,
    [name, phone],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });

      const userId = this.lastID;
      db.run(`INSERT INTO wallets (user_id, balance) VALUES (?, 0)`, [userId]);
      db.run(`INSERT INTO cards (uid, user_id) VALUES (?, ?)`, [card_uid, userId]);
      res.json({ status: "registered", user_id: userId });
    }
  );
});

// 2. Top-up Wallet
app.post('/topup', (req, res) => {
  const { card_uid, amount } = req.body;

  db.get(`SELECT users.id, wallets.balance 
          FROM users 
          JOIN cards ON users.id = cards.user_id 
          JOIN wallets ON users.id = wallets.user_id 
          WHERE cards.uid = ?`, [card_uid], (err, row) => {
    if (err || !row) return res.status(404).json({ error: "Card not found" });

    const newBalance = row.balance + amount;
    db.run(`UPDATE wallets SET balance = ? WHERE user_id = ?`, [newBalance, row.id]);
    db.run(`INSERT INTO transactions (user_id, amount, type) VALUES (?, ?, "credit")`, [row.id, amount]);
    res.json({ status: "success", new_balance: newBalance });
  });
});

// 3. Debit Wallet
app.post('/debit', (req, res) => {
  const { card_uid, amount } = req.body;

  db.get(`SELECT users.id, wallets.balance 
          FROM users 
          JOIN cards ON users.id = cards.user_id 
          JOIN wallets ON users.id = wallets.user_id 
          WHERE cards.uid = ?`, [card_uid], (err, row) => {
    if (err || !row) return res.status(404).json({ error: "Card not found" });

    if (row.balance >= amount) {
      const newBalance = row.balance - amount;
      db.run(`UPDATE wallets SET balance = ? WHERE user_id = ?`, [newBalance, row.id]);
      db.run(`INSERT INTO transactions (user_id, amount, type) VALUES (?, ?, "debit")`, [row.id, amount]);
      res.json({ status: "success", new_balance: newBalance });
    } else {
      res.json({ status: "failed", reason: "insufficient balance" });
    }
  });
});

// 4. Check Balance
app.get('/balance/:card_uid', (req, res) => {
  const card_uid = req.params.card_uid;
  db.get(`SELECT wallets.balance 
          FROM cards 
          JOIN wallets ON cards.user_id = wallets.user_id 
          WHERE cards.uid = ?`, [card_uid], (err, row) => {
    if (err || !row) return res.status(404).json({ error: "Card not found" });
    res.json({ balance: row.balance });
  });
});

// Start server
app.listen(3000, () => console.log("Server running on http://localhost:3000"));
