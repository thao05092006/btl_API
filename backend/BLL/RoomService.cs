using AnNhien.DAL;
using AnNhien.Model.Dtos;
using AnNhien.Model.Models;

namespace AnNhien.BLL;

public sealed class RoomService(IRoomRepository repository)
{
    private static RoomDto Map(Room m) =>
        new(m.Id, m.Number, m.Floor, m.RoomType, m.Capacity, m.Housekeeping);

    public IEnumerable<RoomDto> List(int? floor) => repository.GetAll()
        .Where(m => floor == null || m.Floor == floor).Select(Map);

    public RoomDto? Find(string id) =>
        repository.GetAll().Where(m => m.Id == id).Select(Map).FirstOrDefault();
}
