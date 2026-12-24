mod agent;
mod auth;
mod model;
mod server;

use model::{AgentConfig, ServerConfig};
use std::env;
use std::fs;
use std::process;

fn parse_config_arg(args: &[String]) -> String {
    let mut i = 0;
    while i < args.len() {
        if args[i] == "--config" || args[i] == "-c" {
            if let Some(val) = args.get(i + 1) {
                return val.clone();
            }
        }
        i += 1;
    }
    eprintln!("missing --config <path>");
    process::exit(2);
}

#[tokio::main]
async fn main() {
    let args: Vec<String> = env::args().collect();
    let mode = args.get(1).map(|s| s.as_str()).unwrap_or("");
    let cfg_path = match mode {
        "agent" | "server" => parse_config_arg(&args[2..]),
        _ => {
            eprintln!("Usage:\n  mesh-control-plane server --config <server.json>\n  mesh-control-plane agent --config <agent.json>");
            process::exit(2);
        }
    };

    let raw = fs::read_to_string(&cfg_path).unwrap_or_else(|e| {
        eprintln!("failed to read config {cfg_path}: {e}");
        process::exit(1);
    });

    if mode == "agent" {
        let cfg: AgentConfig = serde_json::from_str(&raw).unwrap_or_else(|e| {
            eprintln!("failed to parse agent config: {e}");
            process::exit(1);
        });
        if let Err(e) = agent::run_agent(cfg).await {
            eprintln!("agent error: {e}");
            process::exit(1);
        }
    } else {
        let cfg: ServerConfig = serde_json::from_str(&raw).unwrap_or_else(|e| {
            eprintln!("failed to parse server config: {e}");
            process::exit(1);
        });
        if let Err(e) = server::run_server(cfg).await {
            eprintln!("server error: {e}");
            process::exit(1);
        }
    }
}
