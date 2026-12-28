using AnNhien.BLL;
using AnNhien.Model.Dtos;
using Microsoft.AspNetCore.Mvc;

namespace AnNhien.API.Controllers;

[ApiController]
[Route("api/rooms")]
public sealed class RoomsController(RoomService rooms) : ControllerBase
{
    [HttpGet]
    public ActionResult<IEnumerable<RoomDto>> List([FromQuery] int? floor)
    {
        if (floor is <= 0)
            return BadRequest(new { error = "Tầng phải lớn hơn 0." });
        return Ok(rooms.List(floor));
    }

    [HttpGet("{id}")]
    public ActionResult<RoomDto> Get(string id) =>
        rooms.Find(id) is { } room ? Ok(room) : NotFound();
}
