module.exports = {
  apps: [
    {
      name: "contracts",
      script: "npm",
      args: "run test",
      cwd: "./contracts",
      ignore_watch: ["node_modules", "dist"]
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