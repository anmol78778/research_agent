import { tool } from "@langchain/core/tools";
import ateve from "../config/ateve.js";
import z from "zod";

const fetchTool=tool(
    async ({url})=>{
          const response=await ateve.fetch({
            url,
          })
          console.log(response)
          return response
    },
    {
        name:"fetch_url",
        description:"fetch and extract from a specific url",
        schema:z.object(
            {
                url:z.string().describe("fetch url")
            }
        )

    }

)

export default fetchTool