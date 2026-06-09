// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

contract VotacionEscolar {
    struct Candidato {
        uint id;
        string nombre;
        uint votos;
    }

    address public admin;
    bool public urnasCerradas;

    Candidato[] public candidatos;
    mapping(address => bool) public votantesAutorizados;
    mapping(address => bool) public yaVoto;

    event CandidatoRegistrado(uint indexed id, string nombre);
    event VotanteAutorizado(address indexed votante);
    // Sin address intencionalmente: nadie puede ver por quién votó quién
    event VotoEmitido(uint indexed candidatoId);
    event UrnasCerradas();

    modifier soloAdmin() {
        require(msg.sender == admin, "Solo el administrador puede realizar esta accion");
        _;
    }

    modifier eleccionAbierta() {
        require(!urnasCerradas, "La eleccion ha finalizado");
        _;
    }

    constructor() {
        admin = msg.sender;
    }

    function registrarCandidato(string calldata nombre) external soloAdmin eleccionAbierta {
        require(bytes(nombre).length > 0, "El nombre no puede estar vacio");
        // Bloquear nuevos candidatos si ya se emitió algún voto
        for (uint i = 0; i < candidatos.length; i++) {
            require(candidatos[i].votos == 0, "No se pueden agregar candidatos una vez iniciada la votacion");
        }
        uint id = candidatos.length;
        candidatos.push(Candidato(id, nombre, 0));
        emit CandidatoRegistrado(id, nombre);
    }

    function autorizarVotante(address votante) external soloAdmin eleccionAbierta {
        require(votante != address(0), "Direccion invalida");
        require(!votantesAutorizados[votante], "Votante ya autorizado");
        votantesAutorizados[votante] = true;
        emit VotanteAutorizado(votante);
    }

    function emitirVoto(uint candidatoId) external eleccionAbierta {
        require(votantesAutorizados[msg.sender], "No estas autorizado para votar");
        require(!yaVoto[msg.sender], "Ya emitiste tu voto");
        require(candidatoId < candidatos.length, "Candidato no existe");

        yaVoto[msg.sender] = true;
        candidatos[candidatoId].votos++;

        emit VotoEmitido(candidatoId);
    }

    function cerrarUrnas() external soloAdmin {
        require(!urnasCerradas, "Las urnas ya estan cerradas");
        urnasCerradas = true;
        emit UrnasCerradas();
    }

    function obtenerCandidatos() external view returns (Candidato[] memory) {
        return candidatos;
    }

    function totalCandidatos() external view returns (uint) {
        return candidatos.length;
    }
}
