import express from 'express'
import dotenv from 'dotenv'
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import llm from './config/llm.js';
import graph from './graph.js';

dotenv.config()


const port = process.env.PORT || 5000
const app = express()
app.use(express.json())

app.get("/", (req, res) => {
    res.json({ "message": "healthy" })
})

app.post("/chat", async (req, res) => {
    const { query } = req.body


    const aiMsg = await graph.invoke({ messages: [{ role: "user", content: query }] });
    console.log(aiMsg.messages[aiMsg.messages.length-1].content)
    return res.json(aiMsg.messages[aiMsg.messages.length-1].content)
})

app.listen(port, () => {
    console.log('server started at', port)
})