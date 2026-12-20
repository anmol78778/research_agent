import { ChatGoogle } from "@langchain/google/node";
import dotenv from "dotenv";

dotenv.config();

const llm = new ChatGoogle({
    apiKey: process.env.GOOGLE_API_KEY,
    model: "gemini-2.5-flash",
});

export default llm;