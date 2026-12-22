"use client"

import { useEffect } from "react"
import config from "./config.json"

export default function Home() {
  useEffect(() => {
    // Initialize the standalone editor only after React has hydrated its shell.
    if (document.getElementById("studio-script")) return
    const boot = document.createElement("script")
    boot.id = "studio-script"
    boot.type = "module"
    boot.src = "/static/js/main.js"
    document.body.appendChild(boot)
  }, [])
  return <>
    <script id="config" type="application/json" dangerouslySetInnerHTML={{__html:JSON.stringify(config)}} />
    <header><div className="bar wrap">
      <a className="brand" href="#beans">Cafe 59 Beans</a>
      <nav/><div className="tools"/>
    </div></header>
    <div id="notice" className="wrap" role="status"/>
    <main className="wrap" id="main" aria-live="polite"><div className="loading"/></main>
    <dialog/>
    <div id="toast" role="status"/>
  </>
}
