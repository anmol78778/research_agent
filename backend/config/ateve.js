import Ateve from "ateve";
import dotenv from 'dotenv'
dotenv.config()
const ateve = new Ateve({
    apiKey:process.env.ATEVE_API_KEY
});


export default ateve