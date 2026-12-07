using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Sanai3y.Data;

namespace Sanai3y.Tests;

/// <summary>
/// Gives every test its own DbContext over a shared SQL Server test database.
/// The schema is created from the EF Core model once per test run, so the tests
/// hit the same rowversion, unique indexes and foreign keys as the real app.
/// </summary>
public sealed class TestDb
{
    private readonly DbContextOptions<AppDbContext> _options;

    public TestDb(DbContextOptions<AppDbContext> options) => _options = options;

    public AppDbContext CreateContext() => new(_options);
}

/// <summary>
/// Creates the test database from the current EF Core model once, then drops it on dispose.
/// </summary>
public sealed class SqlServerFixture : IAsyncLifetime
{
    private string _connectionString = string.Empty;

    public TestDb Db { get; private set; } = null!;

    public async Task InitializeAsync()
    {
        // Read through IConfiguration because it checks both environment variables
        // and (optionally) Sanai3y.Tests/testsettings.json, so the connection string
        // never has to live in source control.
        _connectionString = new ConfigurationBuilder()
            .AddEnvironmentVariables()
            .AddJsonFile("testsettings.json", optional: true)
            .Build()["Sanai3yTests:ConnectionString"]
            ?? throw new InvalidOperationException(
                "Set the Sanai3yTests:ConnectionString environment variable " +
                "(Sanai3yTests__ConnectionString) to a SQL Server connection string. " +
                "The EF Core InMemory provider cannot test RowVersion.");

        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlServer(_connectionString)
            .Options;

        await EnsureDatabaseExistsAsync();

        await using (var context = new AppDbContext(options))
        {
            await context.Database.EnsureDeletedAsync();
        }

        await EnsureDatabaseExistsAsync();

        await using (var context = new AppDbContext(options))
        {
            await context.Database.EnsureCreatedAsync();
        }

        Db = new TestDb(options);
    }

    /// <summary>
    /// EnsureDeletedAsync drops the database but leaves it in a state where the next
    /// EnsureCreatedAsync reuses the old connection, so the created database is not
    /// visible to the connection pool. Creating it with a fresh master connection avoids that.
    /// </summary>
    private async Task EnsureDatabaseExistsAsync()
    {
        var builder = new SqlConnectionStringBuilder(_connectionString);
        var database = builder.InitialCatalog;
        builder.InitialCatalog = "master";

        await using var connection = new SqlConnection(builder.ConnectionString);
        await connection.OpenAsync();

        await using var command = connection.CreateCommand();
        command.CommandText = $"IF DB_ID(@name) IS NULL CREATE DATABASE [{database.Replace("]", "]]")}];";
        command.Parameters.AddWithValue("@name", database);
        await command.ExecuteNonQueryAsync();
    }

    public async Task DisposeAsync()
    {
        await using var context = new AppDbContext(
            new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(_connectionString).Options);
        await context.Database.EnsureDeletedAsync();
    }
}

[CollectionDefinition(nameof(SqlServerCollection))]
public class SqlServerCollection : ICollectionFixture<SqlServerFixture>;
