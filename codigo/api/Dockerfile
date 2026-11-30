# Build em uma imagem com o SDK, roda em outra só com o runtime (imagem final menor).
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY src/ReinoArcano.Api/ReinoArcano.Api.csproj src/ReinoArcano.Api/
RUN dotnet restore src/ReinoArcano.Api/ReinoArcano.Api.csproj
COPY src/ src/
# CI dentro do build: compila e roda os testes xUnit. Se algum falhar, o Render NÃO publica.
COPY tests/ tests/
RUN dotnet test tests/ReinoArcano.Api.Tests -c Release --logger "console;verbosity=normal"
RUN dotnet publish src/ReinoArcano.Api -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:8.0
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_URLS=http://+:8080 ConnectionStrings__Scores="Data Source=/data/scores.db"
VOLUME /data
EXPOSE 8080
ENTRYPOINT ["dotnet", "ReinoArcano.Api.dll"]
