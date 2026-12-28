using System.Text.Json;
using AnNhien.Model.Models;

namespace AnNhien.DAL;

public interface IRoomRepository
{
    IReadOnlyList<Room> GetAll();
}

public sealed class RoomRepository : IRoomRepository
{
    private readonly Room[] rooms;

    public RoomRepository(string file)
    {
        using var stream = File.OpenRead(file);
        rooms = JsonSerializer.Deserialize<Room[]>(stream, new JsonSerializerOptions(JsonSerializerDefaults.Web))
            ?? throw new InvalidDataException("Missing room catalog.");
    }

    public IReadOnlyList<Room> GetAll() => rooms;
}
