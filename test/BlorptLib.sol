// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.13;

import {console} from "forge-std/console.sol";
import {Test} from "forge-std/Test.sol";
import {Vm} from "forge-std/Vm.sol";

/**
 * @title Blorpt-Foundry Helper Library
 * @author clemlak
 * @dev We're using a contract here because libraries cannot have payable functions
 */
contract BlorptLib is Test {
    function deploy(string memory filePath) public payable returns (address deployedAddress) {
        string[] memory inputs = new string[](5);
        inputs[0] = "bun";
        inputs[1] = "run";
        inputs[2] = "./index.ts";
        inputs[3] = "--creation-bytecode";
        inputs[4] = filePath;

        bytes memory creationCode = vm.ffi(inputs);
        console.logBytes(creationCode);
        return deployWithCreationCode(creationCode);
    }

    function deployWithCreationCode(bytes memory creationCode) public payable returns (address deployedAddress) {
        assembly {
            deployedAddress := create(0, add(creationCode, 0x20), mload(creationCode))
        }

        require(deployedAddress != address(0), "BlorptLib could not deploy contract");
        return deployedAddress;
    }
}
