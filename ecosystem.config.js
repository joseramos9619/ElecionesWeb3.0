module.exports = {
  apps: [
    {
      name: "contracts",
      script: "npm",
      args: "run node",
      cwd: "./contracts",
      // El nodo no guarda datos: un reinicio automático borraría el contrato sin avisar
      autorestart: false
    },
    {
      name: "frontend",
      script: "npm",
      args: "run dev",
      cwd: "./frontend",
      ignore_watch: ["node_modules", "dist"]
    },
  ]
}