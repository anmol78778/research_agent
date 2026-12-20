import { tool } from "@langchain/core/tools";
import ateve from "../config/ateve.js";
import z from "zod";

const webSearchTool=tool(
    async ({query})=>{
          const response=await ateve.search({
            query,
            "maxResults":10,
            "safeSearch":true
          })
          console.log(response)
          return response
    },
    {
        name:"web_search",
        description:"search internet for latest info and research",
        schema:z.object(
            {
                query:z.string().describe("web search query")
            }
        )

    }

)

export default webSearchTool