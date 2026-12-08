import { HumanRoom } from "@/src/live/ui/match";
export const metadata={title:"Practice room — Infer-IQ"};
export default async function Page({params}:{params:Promise<{roomId:string}>}){return <HumanRoom code={(await params).roomId.toUpperCase()}/>;}
