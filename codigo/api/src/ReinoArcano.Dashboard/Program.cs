using Microsoft.AspNetCore.Components.Web;
using Microsoft.AspNetCore.Components.WebAssembly.Hosting;
using ReinoArcano.Dashboard;

// Blazor WebAssembly: este C# roda DENTRO do navegador (compilado para WebAssembly).
// Não precisa de servidor próprio: dá para hospedar no GitHub Pages como arquivos estáticos.
var builder = WebAssemblyHostBuilder.CreateDefault(args);
builder.RootComponents.Add<App>("#app");
builder.RootComponents.Add<HeadOutlet>("head::after");

// endereço da API vem de wwwroot/appsettings.json
var api = builder.Configuration["ApiUrl"] ?? "http://localhost:5000";
builder.Services.AddScoped(_ => new HttpClient { BaseAddress = new Uri(api) });
await builder.Build().RunAsync();
