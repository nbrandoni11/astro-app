/** Estimate USD at standard GPT-5.4 mini token rates, checked 2026-12-20.
 * https://developers.openai.com/api/docs/models/gpt-5.4-mini
 * Excludes taxes, tools, regional surcharges and non-standard service tiers. */
export function estimateMiniCost(usage:{input_tokens?:number;output_tokens?:number;input_tokens_details?:{cached_tokens?:number}}|undefined){
 const input=usage?.input_tokens,output=usage?.output_tokens,cached=usage?.input_tokens_details?.cached_tokens??0;
 if(!Number.isInteger(input)||!Number.isInteger(output)||!Number.isInteger(cached)||input!<0||output!<0||cached<0||cached>input!)return null;
 return {usd:((input!-cached)*0.75+cached*0.075+output!*4.5)/1_000_000,rate_date:'2026-12-20',tier:'standard',rates_per_million:{input:0.75,cached_input:0.075,output:4.5}};
}
